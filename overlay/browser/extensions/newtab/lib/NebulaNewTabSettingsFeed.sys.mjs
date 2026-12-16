/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  actionCreators as ac,
  actionTypes as at,
} from "resource://newtab/common/Actions.mjs";

const lazy = {};
ChromeUtils.defineESModuleGetters(lazy, {
  AboutNewTab: "resource:///modules/AboutNewTab.sys.mjs",
  ExtensionSettingsStore:
    "resource://gre/modules/ExtensionSettingsStore.sys.mjs",
});

const PREF_MODE = "browser.nebula.newtab.mode";
const PREF_CUSTOM_URL = "browser.nebula.newtab.customUrl";
const VALID_MODES = new Set(["home", "google", "yahoo", "blank", "custom"]);

function normalizeCustomUrl(raw) {
  const trimmed = String(raw || "").trim();
  if (!trimmed) {
    return "";
  }
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.href;
    }
  } catch {
    // invalid URL
  }
  return "";
}

export function resolveNewTabTargetUrl(mode, customUrl) {
  switch (mode) {
    case "google":
      return "https://www.google.com/";
    case "yahoo":
      return "https://www.yahoo.co.jp/";
    case "blank":
      return "about:blank";
    case "custom":
      return normalizeCustomUrl(customUrl) || "about:newtab";
    case "home":
    default:
      return "about:newtab";
  }
}

export class NebulaNewTabSettingsFeed {
  constructor() {
    this._observing = false;
    this.observe = this.observe.bind(this);
  }

  init() {
    if (!this._observing) {
      Services.prefs.addObserver("browser.nebula.newtab.", this);
      Services.obs.addObserver(this, "newtab-url-changed");
      this._observing = true;
    }
    this._broadcast();
  }

  uninit() {
    if (this._observing) {
      try {
        Services.prefs.removeObserver("browser.nebula.newtab.", this);
        Services.obs.removeObserver(this, "newtab-url-changed");
      } catch {
        // ignore
      }
      this._observing = false;
    }
  }

  observe() {
    this._broadcast();
  }

  _getState() {
    let mode = Services.prefs.getStringPref(PREF_MODE, "home");
    if (!VALID_MODES.has(mode)) {
      mode = "home";
    }
    const customUrl = Services.prefs.getStringPref(PREF_CUSTOM_URL, "");
    return {
      mode,
      customUrl,
      effectiveUrl: lazy.AboutNewTab.newTabURL,
    };
  }

  _broadcast() {
    this.store?.dispatch(
      ac.BroadcastToContent({
        type: at.NEBULA_NEWTAB_SETTINGS_UPDATE,
        data: this._getState(),
      })
    );
  }

  async _setPage(mode, rawCustomUrl) {
    const safeMode = VALID_MODES.has(mode) ? mode : "home";
    if (typeof rawCustomUrl === "string") {
      const normalized =
        rawCustomUrl.trim() === "" ? "" : normalizeCustomUrl(rawCustomUrl);
      if (normalized || rawCustomUrl.trim() === "") {
        Services.prefs.setStringPref(PREF_CUSTOM_URL, normalized);
      }
    }

    try {
      await lazy.ExtensionSettingsStore.initialize();
      const activeExt = lazy.ExtensionSettingsStore.getSetting(
        "url_overrides",
        "newTabURL"
      );
      if (activeExt?.id) {
        lazy.ExtensionSettingsStore.select(null, "url_overrides", "newTabURL");
      }
    } catch {
      // ignore if store not ready
    }

    Services.prefs.setBoolPref("browser.newtabpage.enabled", true);
    Services.prefs.setStringPref(PREF_MODE, safeMode);
    if (typeof lazy.AboutNewTab.applyNebulaNewTabPref === "function") {
      lazy.AboutNewTab.applyNebulaNewTabPref();
    }
    this._broadcast();
  }

  _openInCurrentTab(action) {
    const state = this._getState();
    const targetUrl =
      action.data?.url || resolveNewTabTargetUrl(state.mode, state.customUrl);
    if (!targetUrl || targetUrl === "about:newtab") {
      return;
    }
    const win =
      action._target?.browser?.ownerGlobal ||
      Services.wm.getMostRecentWindow("navigator:browser");
    if (win?.openTrustedLinkIn) {
      win.openTrustedLinkIn(targetUrl, "current");
    }
  }

  onAction(action) {
    switch (action.type) {
      case at.INIT:
        this.init();
        break;
      case at.UNINIT:
        this.uninit();
        break;
      case at.NEBULA_NEWTAB_SETTINGS_REQUEST:
        this._broadcast();
        break;
      case at.NEBULA_NEWTAB_SET_PAGE:
        this._setPage(action.data?.mode, action.data?.customUrl);
        break;
      case at.NEBULA_NEWTAB_OPEN_URL:
        this._openInCurrentTab(action);
        break;
    }
  }
}
