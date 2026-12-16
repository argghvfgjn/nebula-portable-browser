/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/**
 * Independent weather provider abstraction layer for Nebula Browser.
 *
 * New providers (e.g., Japan Meteorological Agency JSON API or another
 * commercial/open weather backend) can be added by implementing:
 *   - id: string
 *   - label: string
 *   - fetchForecast(location): Promise<NormalizedWeatherData>
 *   - searchLocations(query): Promise<LocationResult[]>
 *   - detectCurrentLocation(): Promise<LocationResult>
 * and registering via registerWeatherProvider(id, provider).
 */

import {
  clearTimeout,
  setTimeout,
} from "resource://gre/modules/Timer.sys.mjs";

export const DEFAULT_LOCATION = Object.freeze({
  name: "東京",
  admin1: "東京都",
  country: "日本",
  latitude: 35.6762,
  longitude: 139.6503,
  source: "default",
});

const WEEKDAY_JA = ["日", "月", "火", "水", "木", "金", "土"];
const COMPASS_JA = ["北", "北東", "東", "南東", "南", "南西", "西", "北西"];

function windDirectionToJa(degrees) {
  if (typeof degrees !== "number" || Number.isNaN(degrees)) {
    return "—";
  }
  const idx = Math.round((((degrees % 360) + 360) % 360) / 45) % 8;
  return COMPASS_JA[idx];
}

function mapWmoCode(code, isDay = 1) {
  const day = Boolean(isDay);
  switch (code) {
    case 0:
      return {
        label: day ? "快晴" : "晴れ",
        iconKey: day ? "clear-day" : "clear-night",
      };
    case 1:
      return {
        label: "おおむね晴れ",
        iconKey: day ? "clear-day" : "clear-night",
      };
    case 2:
      return {
        label: "晴れ時々曇り",
        iconKey: day ? "partly-cloudy-day" : "partly-cloudy-night",
      };
    case 3:
      return { label: "曇り", iconKey: "cloudy" };
    case 45:
    case 48:
      return { label: "霧", iconKey: "fog" };
    case 51:
    case 53:
    case 55:
    case 56:
    case 57:
      return { label: "霧雨", iconKey: "drizzle" };
    case 61:
    case 63:
    case 66:
      return { label: "雨", iconKey: "rain" };
    case 65:
    case 67:
      return { label: "強い雨", iconKey: "heavy-rain" };
    case 71:
    case 73:
    case 75:
    case 77:
    case 85:
    case 86:
      return { label: "雪", iconKey: "snow" };
    case 80:
    case 81:
      return { label: "にわか雨", iconKey: "rain" };
    case 82:
      return { label: "激しいにわか雨", iconKey: "heavy-rain" };
    case 95:
    case 96:
    case 99:
      return { label: "雷雨", iconKey: "thunderstorm" };
    default:
      return {
        label: "曇り",
        iconKey: day ? "partly-cloudy-day" : "partly-cloudy-night",
      };
  }
}

async function fetchJsonWithTimeout(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
      headers: {
        Accept: "application/json",
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} from ${url}`);
    }
    return await response.json();
  } finally {
    clearTimeout(timer);
  }
}

function parseHourPrefix(timeIso) {
  // Open-Meteo returns local timestamps like "2026-12-17T14:00"
  const m = String(timeIso || "").match(/T(\d{2}):/);
  return m ? `${Number(m[1])}時` : "";
}

function parseDayLabel(dateIso, index) {
  if (index === 0) {
    return "今日";
  }
  const m = String(dateIso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) {
    return dateIso || "";
  }
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${WEEKDAY_JA[dt.getUTCDay()]}曜`;
}

function computePressureTrend(hourlyTimes, hourlyPressures, currentIndex) {
  if (
    !Array.isArray(hourlyPressures) ||
    currentIndex < 0 ||
    currentIndex >= hourlyPressures.length
  ) {
    return "steady";
  }
  const nowP = hourlyPressures[currentIndex];
  const prevIdx = Math.max(0, currentIndex - 3);
  const nextIdx = Math.min(hourlyPressures.length - 1, currentIndex + 3);
  const delta =
    currentIndex >= 3
      ? nowP - hourlyPressures[prevIdx]
      : hourlyPressures[nextIdx] - nowP;
  if (typeof delta !== "number" || Number.isNaN(delta)) {
    return "steady";
  }
  if (delta >= 0.8) {
    return "rising";
  }
  if (delta <= -0.8) {
    return "falling";
  }
  return "steady";
}

export const OpenMeteoProvider = {
  id: "open-meteo",
  label: "Open-Meteo",

  async fetchForecast(rawLocation) {
    const location = {
      ...DEFAULT_LOCATION,
      ...(rawLocation || {}),
    };

    const params = new URLSearchParams({
      latitude: String(location.latitude),
      longitude: String(location.longitude),
      current: [
        "temperature_2m",
        "relative_humidity_2m",
        "apparent_temperature",
        "is_day",
        "weather_code",
        "pressure_msl",
        "wind_speed_10m",
        "wind_direction_10m",
        "dew_point_2m",
      ].join(","),
      hourly: [
        "temperature_2m",
        "precipitation_probability",
        "weather_code",
        "is_day",
        "pressure_msl",
        "uv_index",
        "visibility",
      ].join(","),
      daily: [
        "weather_code",
        "temperature_2m_max",
        "temperature_2m_min",
        "precipitation_probability_max",
      ].join(","),
      timezone: "auto",
      forecast_days: "7",
    });

    const data = await fetchJsonWithTimeout(
      `https://api.open-meteo.com/v1/forecast?${params.toString()}`
    );

    const cur = data.current || {};
    const hourlyObj = data.hourly || {};
    const dailyObj = data.daily || {};
    const hourlyTimes = hourlyObj.time || [];
    const currentTimePrefix = String(cur.time || "").slice(0, 13);

    let startIndex = hourlyTimes.findIndex(t =>
      String(t).startsWith(currentTimePrefix)
    );
    if (startIndex < 0) {
      startIndex = 0;
    }

    const hourly = [];
    const maxHourly = Math.min(hourlyTimes.length, startIndex + 24);
    for (let i = startIndex; i < maxHourly; i++) {
      const code = hourlyObj.weather_code?.[i] ?? 0;
      const isDay = hourlyObj.is_day?.[i] ?? 1;
      const mapped = mapWmoCode(code, isDay);
      hourly.push({
        timeIso: hourlyTimes[i],
        hourLabel: i === startIndex ? "現在" : parseHourPrefix(hourlyTimes[i]),
        temperature: Math.round(hourlyObj.temperature_2m?.[i] ?? 0),
        weatherCode: code,
        iconKey: mapped.iconKey,
        conditionLabel: mapped.label,
        isDay: Boolean(isDay),
        precipProbability: Math.round(
          hourlyObj.precipitation_probability?.[i] ?? 0
        ),
      });
    }

    const dailyTimes = dailyObj.time || [];
    const daily = [];
    for (let i = 0; i < Math.min(7, dailyTimes.length); i++) {
      const code = dailyObj.weather_code?.[i] ?? 0;
      const mapped = mapWmoCode(code, 1);
      daily.push({
        dateIso: dailyTimes[i],
        dayLabel: parseDayLabel(dailyTimes[i], i),
        weatherCode: code,
        iconKey: mapped.iconKey,
        conditionLabel: mapped.label,
        tempMin: Math.round(dailyObj.temperature_2m_min?.[i] ?? 0),
        tempMax: Math.round(dailyObj.temperature_2m_max?.[i] ?? 0),
        precipProbabilityMax: Math.round(
          dailyObj.precipitation_probability_max?.[i] ?? 0
        ),
      });
    }

    const currentMapped = mapWmoCode(cur.weather_code ?? 0, cur.is_day ?? 1);
    const uvRaw = hourlyObj.uv_index?.[startIndex];
    const visMeters = hourlyObj.visibility?.[startIndex];
    const pressureMsl =
      typeof cur.pressure_msl === "number"
        ? Math.round(cur.pressure_msl)
        : Math.round(hourlyObj.pressure_msl?.[startIndex] ?? 0);

    return {
      providerId: this.id,
      providerLabel: this.label,
      location,
      fetchedAt: Date.now(),
      current: {
        temperature: Math.round(cur.temperature_2m ?? 0),
        apparentTemperature: Math.round(
          cur.apparent_temperature ?? cur.temperature_2m ?? 0
        ),
        weatherCode: cur.weather_code ?? 0,
        conditionLabel: currentMapped.label,
        iconKey: currentMapped.iconKey,
        isDay: Boolean(cur.is_day ?? 1),
        humidity: Math.round(cur.relative_humidity_2m ?? 0),
        dewPoint:
          typeof cur.dew_point_2m === "number"
            ? Math.round(cur.dew_point_2m)
            : null,
        pressureMsl,
        pressureTrend: computePressureTrend(
          hourlyTimes,
          hourlyObj.pressure_msl,
          startIndex
        ),
        windSpeed: Math.round(cur.wind_speed_10m ?? 0),
        windDirection: cur.wind_direction_10m ?? null,
        windDirectionLabel: windDirectionToJa(cur.wind_direction_10m),
        uvIndex:
          typeof uvRaw === "number" ? Math.round(uvRaw * 10) / 10 : null,
        visibilityKm:
          typeof visMeters === "number"
            ? Math.round((visMeters / 1000) * 10) / 10
            : null,
        highTemp: daily[0]?.tempMax ?? Math.round(cur.temperature_2m ?? 0),
        lowTemp: daily[0]?.tempMin ?? Math.round(cur.temperature_2m ?? 0),
      },
      hourly,
      daily,
    };
  },

  async searchLocations(query) {
    const trimmed = String(query || "").trim();
    if (!trimmed) {
      return [];
    }

    const doQuery = async lang => {
      const params = new URLSearchParams({
        name: trimmed,
        count: "6",
        format: "json",
      });
      if (lang) {
        params.set("language", lang);
      }
      const res = await fetchJsonWithTimeout(
        `https://geocoding-api.open-meteo.com/v1/search?${params.toString()}`
      );
      return Array.isArray(res.results) ? res.results : [];
    };

    let results = await doQuery("ja");
    if (!results.length) {
      results = await doQuery("en");
    }

    return results.map(item => ({
      name: item.name,
      admin1: item.admin1 || "",
      country: item.country || "",
      latitude: item.latitude,
      longitude: item.longitude,
      source: "manual",
    }));
  },

  async detectCurrentLocation() {
    const endpoints = [
      async () => {
        const d = await fetchJsonWithTimeout(
          "https://get.geojs.io/v1/ip/geo.json",
          6000
        );
        const lat = parseFloat(d.latitude);
        const lon = parseFloat(d.longitude);
        if (Number.isFinite(lat) && Number.isFinite(lon)) {
          return {
            name: d.city || d.region || "現在地",
            admin1: d.region || "",
            country: d.country || "",
            latitude: lat,
            longitude: lon,
            source: "auto",
          };
        }
        return null;
      },
      async () => {
        const d = await fetchJsonWithTimeout("https://ipwho.is/", 6000);
        if (
          d &&
          d.success !== false &&
          Number.isFinite(d.latitude) &&
          Number.isFinite(d.longitude)
        ) {
          return {
            name: d.city || d.region || "現在地",
            admin1: d.region || "",
            country: d.country || "",
            latitude: d.latitude,
            longitude: d.longitude,
            source: "auto",
          };
        }
        return null;
      },
    ];

    for (const lookup of endpoints) {
      try {
        const loc = await lookup();
        if (loc) {
          return loc;
        }
      } catch {
        // Try next endpoint
      }
    }
    return { ...DEFAULT_LOCATION };
  },
};

const PROVIDERS = new Map([[OpenMeteoProvider.id, OpenMeteoProvider]]);

export function registerWeatherProvider(id, provider) {
  PROVIDERS.set(id, provider);
}

export function getWeatherProvider(id = "open-meteo") {
  return PROVIDERS.get(id) || OpenMeteoProvider;
}
