/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  actionCreators as ac,
  actionTypes as at,
} from "resource://newtab/common/Actions.mjs";
import {
  DEFAULT_LOCATION,
  getWeatherProvider,
} from "resource://newtab/lib/NebulaWeatherProvider.sys.mjs";

const PREF_BRANCH = "browser.newtabpage.activity-stream.";
const PREF_PROVIDER = `${PREF_BRANCH}nebula.weather.provider`;
const PREF_LOCATION = `${PREF_BRANCH}nebula.weather.location`;
const PREF_SAVED_LOCATIONS = `${PREF_BRANCH}nebula.weather.savedLocations`;
const PREF_CACHE = `${PREF_BRANCH}nebula.weather.cache`;
const CACHE_TTL_MS = 30 * 60 * 1000;

function readJsonPref(prefName, fallback) {
  try {
    const raw = Services.prefs.getStringPref(prefName, "");
    if (!raw) {
      return fallback;
    }
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function writeJsonPref(prefName, value) {
  try {
    Services.prefs.setStringPref(prefName, JSON.stringify(value));
  } catch (e) {
    console.error("NebulaWeatherFeed: failed writing pref", prefName, e);
  }
}

function sameCoords(a, b) {
  if (!a || !b) {
    return false;
  }
  return (
    Math.abs(Number(a.latitude) - Number(b.latitude)) < 0.01 &&
    Math.abs(Number(a.longitude) - Number(b.longitude)) < 0.01
  );
}

export class NebulaWeatherFeed {
  constructor() {
    this._cache = null;
    this._inFlight = null;
  }

  _getProvider() {
    const providerId = Services.prefs.getStringPref(
      PREF_PROVIDER,
      "open-meteo"
    );
    return getWeatherProvider(providerId);
  }

  _getSavedLocations() {
    const list = readJsonPref(PREF_SAVED_LOCATIONS, []);
    return Array.isArray(list) ? list : [];
  }

  _addSavedLocation(loc) {
    if (!loc || !Number.isFinite(loc.latitude) || !Number.isFinite(loc.longitude)) {
      return this._getSavedLocations();
    }
    const existing = this._getSavedLocations().filter(
      item => !sameCoords(item, loc)
    );
    const updated = [loc, ...existing].slice(0, 6);
    writeJsonPref(PREF_SAVED_LOCATIONS, updated);
    return updated;
  }

  _getStoredLocation() {
    const loc = readJsonPref(PREF_LOCATION, null);
    if (
      loc &&
      Number.isFinite(Number(loc.latitude)) &&
      Number.isFinite(Number(loc.longitude))
    ) {
      return loc;
    }
    return null;
  }

  _loadCache() {
    if (this._cache) {
      return this._cache;
    }
    const cached = readJsonPref(PREF_CACHE, null);
    if (cached && cached.fetchedAt && cached.current && cached.location) {
      this._cache = cached;
      return cached;
    }
    return null;
  }

  _saveCache(data) {
    this._cache = data;
    writeJsonPref(PREF_CACHE, data);
  }

  _broadcast(payload) {
    this.store?.dispatch(
      ac.BroadcastToContent({
        type: at.NEBULA_WEATHER_UPDATE,
        data: {
          ...payload,
          savedLocations: this._getSavedLocations(),
        },
      })
    );
  }

  async _ensureLocation() {
    const stored = this._getStoredLocation();
    if (stored) {
      return stored;
    }
    const provider = this._getProvider();
    let detected = { ...DEFAULT_LOCATION };
    try {
      detected = await provider.detectCurrentLocation();
    } catch {
      detected = { ...DEFAULT_LOCATION };
    }
    writeJsonPref(PREF_LOCATION, detected);
    this._addSavedLocation(detected);
    return detected;
  }

  async fetchWeather(force = false) {
    const enabled = this.store?.getState()?.Prefs?.values?.[
      "nebula.clockWeather.enabled"
    ];
    if (enabled === false && !force) {
      return;
    }

    const storedLoc = this._getStoredLocation();
    const cached = this._loadCache();
    const now = Date.now();
    if (
      !force &&
      cached &&
      storedLoc &&
      sameCoords(cached.location, storedLoc) &&
      now - cached.fetchedAt < CACHE_TTL_MS
    ) {
      this._broadcast({
        status: "ready",
        data: cached,
        error: null,
      });
      return;
    }

    if (this._inFlight && !force) {
      return this._inFlight;
    }

    this._broadcast({
      status: "loading",
      data: cached,
      error: null,
    });

    this._inFlight = (async () => {
      try {
        const location = await this._ensureLocation();
        const provider = this._getProvider();
        const fresh = await provider.fetchForecast(location);
        this._saveCache(fresh);
        this._broadcast({
          status: "ready",
          data: fresh,
          error: null,
        });
      } catch (e) {
        console.error("NebulaWeatherFeed: fetch failed", e);
        this._broadcast({
          status: cached ? "ready" : "error",
          data: cached,
          error: "天気情報の取得に失敗しました",
        });
      } finally {
        this._inFlight = null;
      }
    })();

    return this._inFlight;
  }

  async searchLocations(query) {
    const trimmed = String(query || "").trim();
    if (!trimmed) {
      this.store?.dispatch(
        ac.BroadcastToContent({
          type: at.NEBULA_WEATHER_SEARCH_RESULTS,
          data: { query: "", results: [], searching: false },
        })
      );
      return;
    }
    this.store?.dispatch(
      ac.BroadcastToContent({
        type: at.NEBULA_WEATHER_SEARCH_RESULTS,
        data: { query: trimmed, results: [], searching: true },
      })
    );
    try {
      const results = await this._getProvider().searchLocations(trimmed);
      this.store?.dispatch(
        ac.BroadcastToContent({
          type: at.NEBULA_WEATHER_SEARCH_RESULTS,
          data: { query: trimmed, results, searching: false },
        })
      );
    } catch (e) {
      console.error("NebulaWeatherFeed: search failed", e);
      this.store?.dispatch(
        ac.BroadcastToContent({
          type: at.NEBULA_WEATHER_SEARCH_RESULTS,
          data: { query: trimmed, results: [], searching: false },
        })
      );
    }
  }

  async setLocation(loc) {
    if (
      !loc ||
      !Number.isFinite(Number(loc.latitude)) ||
      !Number.isFinite(Number(loc.longitude))
    ) {
      return;
    }
    const clean = {
      name: String(loc.name || "選択した都市"),
      admin1: String(loc.admin1 || ""),
      country: String(loc.country || ""),
      latitude: Number(loc.latitude),
      longitude: Number(loc.longitude),
      source: loc.source === "auto" ? "auto" : "manual",
    };
    writeJsonPref(PREF_LOCATION, clean);
    this._addSavedLocation(clean);
    this._cache = null;
    await this.fetchWeather(true);
  }

  async detectLocation() {
    this._broadcast({
      status: "loading",
      data: this._loadCache(),
      error: null,
    });
    const loc = await this._getProvider().detectCurrentLocation();
    await this.setLocation(loc);
  }

  onAction(action) {
    switch (action.type) {
      case at.INIT:
        this.fetchWeather(false);
        break;
      case at.NEBULA_WEATHER_REQUEST:
        this.fetchWeather(Boolean(action.data?.force));
        break;
      case at.NEBULA_WEATHER_SEARCH:
        this.searchLocations(action.data?.query);
        break;
      case at.NEBULA_WEATHER_SET_LOCATION:
        this.setLocation(action.data);
        break;
      case at.NEBULA_WEATHER_DETECT_LOCATION:
        this.detectLocation();
        break;
      case at.PREF_CHANGED:
        if (
          action.data?.name === "nebula.clockWeather.enabled" &&
          action.data?.value
        ) {
          this.fetchWeather(false);
        }
        break;
    }
  }
}
