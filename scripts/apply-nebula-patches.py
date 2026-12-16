#!/usr/bin/env python3
# This Source Code Form is subject to the terms of the Mozilla Public
# License, v. 2.0. If a copy of the MPL was not distributed with this
# file, You can obtain one at http://mozilla.org/MPL/2.0/.

"""
Applies Nebula Browser overlays and surgical patches to an upstream
mozilla-firefox/firefox checkout (and optional firefox-l10n checkout).
"""

from __future__ import annotations

import argparse
import os
import shutil
from pathlib import Path


def read_text(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def write_text(path: Path, content: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        f.write(content)


def replace_once(path: Path, target: str, replacement: str, marker: str, label: str) -> None:
    content = read_text(path)
    if marker in content:
        print(f"[skip] Already patched: {label} ({path})")
        return
    if target not in content:
        raise RuntimeError(f"Patch anchor not found for '{label}' in {path}")
    updated = content.replace(target, replacement, 1)
    write_text(path, updated)
    print(f"[ok] Patched: {label} ({path})")


def append_if_missing(path: Path, block: str, marker: str, label: str) -> None:
    content = read_text(path)
    if marker in content:
        print(f"[skip] Already appended: {label} ({path})")
        return
    sep = "" if content.endswith("\n") else "\n"
    write_text(path, content + sep + "\n" + block.lstrip("\n"))
    print(f"[ok] Appended: {label} ({path})")


def copy_overlay(overlay_dir: Path, src_dir: Path) -> None:
    if not overlay_dir.is_dir():
        raise RuntimeError(f"Overlay directory missing: {overlay_dir}")
    count = 0
    for item in overlay_dir.rglob("*"):
        if item.is_file():
            rel = item.relative_to(overlay_dir)
            dest = src_dir / rel
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(item, dest)
            count += 1
    print(f"[ok] Copied {count} overlay files into {src_dir}")


def patch_firefox_js(src_dir: Path) -> None:
    path = src_dir / "browser" / "app" / "profile" / "firefox.js"
    marker = "// --- Nebula Browser Defaults ---"
    block = """
// --- Nebula Browser Defaults ---
// Enable App Language switcher in about:preferences#languages and default to Japanese UI.
pref("intl.multilingual.enabled", true);
pref("intl.multilingual.downloadEnabled", true);
pref("intl.multilingual.liveReload", true);
pref("intl.locale.requested", "ja");

// New Tab page mode controlled via AboutNewTab.sys.mjs
pref("browser.nebula.newtab.mode", "home");
pref("browser.nebula.newtab.customUrl", "");

// Nebula New Tab defaults
pref("browser.newtabpage.activity-stream.hideLogo", true);
pref("browser.newtabpage.activity-stream.feeds.section.topstories", false);
pref("browser.newtabpage.activity-stream.feeds.system.topstories", true);
pref("browser.newtabpage.activity-stream.widgets.enabled", true);
pref("browser.newtabpage.activity-stream.widgets.marketGate.enabled", false);
pref("browser.newtabpage.activity-stream.widgets.system.clocks.enabled", true);
pref("browser.newtabpage.activity-stream.widgets.system.focusTimer.enabled", true);
pref("browser.newtabpage.activity-stream.widgets.system.lists.enabled", true);
pref("browser.newtabpage.activity-stream.widgets.system.weather.enabled", false);
pref("browser.newtabpage.activity-stream.widgets.weather.enabled", false);
pref("browser.newtabpage.activity-stream.showWeather", false);
pref("browser.newtabpage.activity-stream.newtabWallpapers.enabled", true);
pref("browser.newtabpage.activity-stream.nebula.clockWeather.enabled", true);
pref("browser.newtabpage.activity-stream.nebula.rss.enabled", true);
"""
    append_if_missing(path, block, marker, "firefox.js Nebula defaults")


def patch_about_newtab(src_dir: Path) -> None:
    path = src_dir / "browser" / "modules" / "AboutNewTab.sys.mjs"

    replace_once(
        path,
        "    // More initialization happens here\n    this.toggleActivityStream(true);\n    this.initialized = true;",
        """    // More initialization happens here
    this.toggleActivityStream(true);
    Services.prefs.addObserver("browser.nebula.newtab.", this);
    this.applyNebulaNewTabPref();
    this.initialized = true;""",
        "this.applyNebulaNewTabPref();",
        "AboutNewTab init hook",
    )

    replace_once(
        path,
        "  get newTabURL() {",
        """  applyNebulaNewTabPref() {
    let mode = Services.prefs.getStringPref("browser.nebula.newtab.mode", "home");
    let customUrl = Services.prefs
      .getStringPref("browser.nebula.newtab.customUrl", "")
      .trim();
    if (mode === "google") {
      this.newTabURL = "https://www.google.com/";
    } else if (mode === "yahoo") {
      this.newTabURL = "https://www.yahoo.co.jp/";
    } else if (mode === "blank") {
      this.newTabURL = "about:blank";
    } else if (mode === "custom") {
      let normalized = customUrl;
      if (normalized && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(normalized)) {
        normalized = `https://${normalized}`;
      }
      try {
        let parsed = new URL(normalized);
        if (parsed.protocol === "http:" || parsed.protocol === "https:") {
          this.newTabURL = parsed.href;
          return;
        }
      } catch {
        // Fall back to default home if URL is invalid
      }
      this.resetNewTabURL();
    } else {
      this.resetNewTabURL();
    }
  },

  get newTabURL() {""",
        "applyNebulaNewTabPref() {",
        "AboutNewTab applyNebulaNewTabPref method",
    )

    replace_once(
        path,
        "    try {\n      Services.obs.removeObserver(this, TOPIC_APP_QUIT);",
        """    try {
      Services.prefs.removeObserver("browser.nebula.newtab.", this);
      Services.obs.removeObserver(this, TOPIC_APP_QUIT);""",
        'Services.prefs.removeObserver("browser.nebula.newtab.", this);',
        "AboutNewTab uninit pref observer cleanup",
    )

    replace_once(
        path,
        "  observe(subject, topic) {\n    switch (topic) {",
        """  observe(subject, topic) {
    switch (topic) {
      case "nsPref:changed": {
        this.applyNebulaNewTabPref();
        break;
      }""",
        'case "nsPref:changed": {',
        "AboutNewTab observe nsPref:changed",
    )


def patch_home_startup_preferences(src_dir: Path) -> None:
    path = src_dir / "browser" / "components" / "preferences" / "config" / "home-startup.mjs"

    replace_once(
        path,
        '  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",',
        """  AboutNewTab: "resource:///modules/AboutNewTab.sys.mjs",
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",""",
        'AboutNewTab: "resource:///modules/AboutNewTab.sys.mjs",',
        "home-startup.mjs import AboutNewTab",
    )

    replace_once(
        path,
        '  { id: "browser.newtabpage.enabled", type: "bool" },',
        """  { id: "browser.newtabpage.enabled", type: "bool" },
  { id: "browser.nebula.newtab.mode", type: "string" },
  { id: "browser.nebula.newtab.customUrl", type: "string" },""",
        'id: "browser.nebula.newtab.mode"',
        "home-startup.mjs register Nebula newtab prefs",
    )

    old_setting = """  panelPrefs.addSetting({
    id: "homepageNewTabs",
    pref: "browser.newtabpage.enabled",
    setup(onChange) {
      let refreshExtensions = async () => {
        newTabExtOptions = await getExtensionOptions(
          URL_OVERRIDES_TYPE,
          NEW_TAB_KEY
        );
        if (!prefWindow.closed) {
          onChange();
          let activeId = getActiveExtensionForSetting(
            URL_OVERRIDES_TYPE,
            NEW_TAB_KEY
          )?.id;
          forceSelectValue(prefWindow, "homepageNewTabs", activeId);
        }
      };

      refreshExtensions().catch(e =>
        console.error("Failed to refresh new tab extensions", e)
      );

      let onExtensionChange = makeExtensionSettingChangedListener(
        URL_OVERRIDES_TYPE,
        NEW_TAB_KEY,
        refreshExtensions
      );
      lazy.Management.on("extension-setting-changed", onExtensionChange);

      // Pick up extension installs that set AboutNewTab.newTabURL directly.
      let newTabObserver = () => refreshExtensions();
      Services.obs.addObserver(newTabObserver, "newtab-url-changed");

      let addonListener = makeAddonListenerForRefresh(refreshExtensions);
      lazy.AddonManager.addAddonListener(addonListener);

      return () => {
        lazy.AddonManager.removeAddonListener(addonListener);
        Services.obs.removeObserver(newTabObserver, "newtab-url-changed");
        lazy.Management.off("extension-setting-changed", onExtensionChange);
      };
    },
    get(prefVal) {
      // No URL-based fallback — new tab extensions always register
      // through ExtensionSettingsStore.
      let activeId = getActiveExtensionForSetting(
        URL_OVERRIDES_TYPE,
        NEW_TAB_KEY
      )?.id;
      if (activeId) {
        return activeId;
      }
      return prefVal ? "home" : "blank";
    },
    set(inputVal) {
      if (inputVal === "home" || inputVal === "blank") {
        let currentAddon = getActiveExtensionForSetting(
          URL_OVERRIDES_TYPE,
          NEW_TAB_KEY
        );
        if (currentAddon) {
          try {
            // Deselecting via the low-level API is sufficient here;
            // the url_overrides machinery listens for this and resets
            // AboutNewTab.newTabURL.
            lazy.ExtensionSettingsStore.select(
              null,
              URL_OVERRIDES_TYPE,
              NEW_TAB_KEY
            );
          } catch (e) {
            console.error("Failed to deselect new tab extension", e);
          }
        }
        return inputVal === "home";
      }
      try {
        lazy.ExtensionSettingsStore.select(
          inputVal,
          URL_OVERRIDES_TYPE,
          NEW_TAB_KEY
        );
      } catch (e) {
        console.error("Failed to select new tab extension", e);
      }
      return true;
    },
    getControlConfig(config) {
      // `config` is retained across renders, so filter back to the
      // static builtins before reattaching the current extension entries.
      let builtinValues = new Set(["home", "blank"]);"""

    new_setting = """  const NEBULA_NEWTAB_MODES = new Set(["home", "google", "yahoo", "blank", "custom"]);
  panelPrefs.addSetting({
    id: "homepageNewTabs",
    pref: "browser.nebula.newtab.mode",
    setup(onChange) {
      let refreshExtensions = async () => {
        newTabExtOptions = await getExtensionOptions(
          URL_OVERRIDES_TYPE,
          NEW_TAB_KEY
        );
        if (!prefWindow.closed) {
          onChange();
          let activeId = getActiveExtensionForSetting(
            URL_OVERRIDES_TYPE,
            NEW_TAB_KEY
          )?.id;
          forceSelectValue(prefWindow, "homepageNewTabs", activeId);
        }
      };

      refreshExtensions().catch(e =>
        console.error("Failed to refresh new tab extensions", e)
      );

      let onExtensionChange = makeExtensionSettingChangedListener(
        URL_OVERRIDES_TYPE,
        NEW_TAB_KEY,
        refreshExtensions
      );
      lazy.Management.on("extension-setting-changed", onExtensionChange);

      // Pick up extension installs that set AboutNewTab.newTabURL directly.
      let newTabObserver = () => refreshExtensions();
      Services.obs.addObserver(newTabObserver, "newtab-url-changed");

      let addonListener = makeAddonListenerForRefresh(refreshExtensions);
      lazy.AddonManager.addAddonListener(addonListener);

      return () => {
        lazy.AddonManager.removeAddonListener(addonListener);
        Services.obs.removeObserver(newTabObserver, "newtab-url-changed");
        lazy.Management.off("extension-setting-changed", onExtensionChange);
      };
    },
    get(prefVal) {
      let activeId = getActiveExtensionForSetting(
        URL_OVERRIDES_TYPE,
        NEW_TAB_KEY
      )?.id;
      if (activeId) {
        return activeId;
      }
      if (NEBULA_NEWTAB_MODES.has(prefVal)) {
        if (
          prefVal === "home" &&
          !Services.prefs.getBoolPref("browser.newtabpage.enabled", true)
        ) {
          return "blank";
        }
        return prefVal;
      }
      return "home";
    },
    set(inputVal) {
      if (NEBULA_NEWTAB_MODES.has(inputVal)) {
        let currentAddon = getActiveExtensionForSetting(
          URL_OVERRIDES_TYPE,
          NEW_TAB_KEY
        );
        if (currentAddon) {
          try {
            lazy.ExtensionSettingsStore.select(
              null,
              URL_OVERRIDES_TYPE,
              NEW_TAB_KEY
            );
          } catch (e) {
            console.error("Failed to deselect new tab extension", e);
          }
        }
        Services.prefs.setBoolPref("browser.newtabpage.enabled", true);
        Services.prefs.setStringPref("browser.nebula.newtab.mode", inputVal);
        lazy.AboutNewTab.applyNebulaNewTabPref();
        return inputVal;
      }
      try {
        lazy.ExtensionSettingsStore.select(
          inputVal,
          URL_OVERRIDES_TYPE,
          NEW_TAB_KEY
        );
      } catch (e) {
        console.error("Failed to select new tab extension", e);
      }
      return "home";
    },
    getControlConfig(config) {
      let builtinValues = new Set(["home", "google", "yahoo", "blank", "custom"]);"""

    replace_once(
        path,
        old_setting,
        new_setting,
        "const NEBULA_NEWTAB_MODES =",
        "home-startup.mjs homepageNewTabs setting",
    )

    replace_once(
        path,
        '  // Homepage / Restore Defaults button',
        """  panelPrefs.addSetting({
    id: "homepageNewTabsCustomUrl",
    pref: "browser.nebula.newtab.customUrl",
    deps: ["homepageNewTabs"],
    visible: ({ homepageNewTabs }) => homepageNewTabs.value === "custom",
    set(val) {
      let trimmed = String(val || "").trim();
      if (trimmed && !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed)) {
        trimmed = `https://${trimmed}`;
      }
      Services.prefs.setStringPref("browser.nebula.newtab.customUrl", trimmed);
      lazy.AboutNewTab.applyNebulaNewTabPref();
      return trimmed;
    },
  });

  // Homepage / Restore Defaults button""",
        'id: "homepageNewTabsCustomUrl"',
        "home-startup.mjs homepageNewTabsCustomUrl setting",
    )

    old_item = """      {
        id: "homepageNewTabs",
        subcategory: "newtabOverride",
        control: "moz-select",
        l10nId: "home-homepage-new-tabs",
        options: [
          {
            value: "home",
            l10nId: "home-mode-choice-default-fx",
          },
          { value: "blank", l10nId: "home-mode-choice-blank" },
        ],
      },"""

    new_item = """      {
        id: "homepageNewTabs",
        subcategory: "newtabOverride",
        control: "moz-select",
        l10nId: "home-homepage-new-tabs",
        options: [
          { value: "home", l10nId: "nebula-newtab-mode-home" },
          { value: "google", l10nId: "nebula-newtab-mode-google" },
          { value: "yahoo", l10nId: "nebula-newtab-mode-yahoo" },
          { value: "blank", l10nId: "nebula-newtab-mode-blank" },
          { value: "custom", l10nId: "nebula-newtab-mode-custom" },
        ],
      },
      {
        id: "homepageNewTabsCustomUrl",
        control: "moz-input-text",
        l10nId: "nebula-newtab-custom-url-input",
      },"""

    replace_once(
        path,
        old_item,
        new_item,
        'l10nId: "nebula-newtab-mode-home"',
        "home-startup.mjs homepageNewTabs UI options",
    )


def patch_preferences_ftl(src_dir: Path, l10n_dir: Path | None) -> None:
    en_ftl = src_dir / "browser" / "locales" / "en-US" / "browser" / "preferences" / "preferences.ftl"
    en_block = """
## Nebula Browser New Tab Page Settings
nebula-newtab-mode-home =
    .label = Nebula Default Home
nebula-newtab-mode-google =
    .label = Google (https://www.google.com)
nebula-newtab-mode-yahoo =
    .label = Yahoo! JAPAN (https://www.yahoo.co.jp)
nebula-newtab-mode-blank =
    .label = Blank Page
nebula-newtab-mode-custom =
    .label = Custom URL…
nebula-newtab-custom-url-input =
    .label = Custom URL for new tabs
    .placeholder = https://example.com
"""
    append_if_missing(en_ftl, en_block, "nebula-newtab-mode-home =", "en-US preferences.ftl")

    if l10n_dir and l10n_dir.is_dir():
        ja_ftl = l10n_dir / "ja" / "browser" / "browser" / "preferences" / "preferences.ftl"
        if ja_ftl.is_file():
            ja_block = """
## Nebula Browser 新規タブ設定
nebula-newtab-mode-home =
    .label = Nebula 標準ホーム
nebula-newtab-mode-google =
    .label = Google (https://www.google.com)
nebula-newtab-mode-yahoo =
    .label = Yahoo! JAPAN (https://www.yahoo.co.jp)
nebula-newtab-mode-blank =
    .label = 空白ページ
nebula-newtab-mode-custom =
    .label = 任意のカスタム URL…
nebula-newtab-custom-url-input =
    .label = 新規タブで開くカスタム URL
    .placeholder = https://example.com
"""
            append_if_missing(ja_ftl, ja_block, "nebula-newtab-mode-home =", "ja preferences.ftl")
        else:
            raise RuntimeError(f"Expected ja preferences.ftl not found at {ja_ftl}")


def patch_newtab_actions(src_dir: Path) -> None:
    path = src_dir / "browser" / "extensions" / "newtab" / "common" / "Actions.mjs"
    replace_once(
        path,
        '  "ABOUT_SPONSORED_TOP_SITES",',
        """  "ABOUT_SPONSORED_TOP_SITES",
  "NEBULA_NEWTAB_OPEN_URL",
  "NEBULA_NEWTAB_SET_PAGE",
  "NEBULA_NEWTAB_SETTINGS_REQUEST",
  "NEBULA_NEWTAB_SETTINGS_UPDATE",
  "NEBULA_RSS_ADD_FEED",
  "NEBULA_RSS_REMOVE_FEED",
  "NEBULA_RSS_REQUEST",
  "NEBULA_RSS_TOGGLE_FEED",
  "NEBULA_RSS_UPDATE",
  "NEBULA_WEATHER_DETECT_LOCATION",
  "NEBULA_WEATHER_REQUEST",
  "NEBULA_WEATHER_SEARCH",
  "NEBULA_WEATHER_SEARCH_RESULTS",
  "NEBULA_WEATHER_SET_LOCATION",
  "NEBULA_WEATHER_UPDATE",""",
        '"NEBULA_WEATHER_UPDATE",',
        "Actions.mjs Nebula action types",
    )


def patch_newtab_reducers(src_dir: Path) -> None:
    path = src_dir / "browser" / "extensions" / "newtab" / "common" / "Reducers.sys.mjs"

    replace_once(
        path,
        "export const INITIAL_STATE = {",
        """export const INITIAL_STATE = {
  NebulaWeather: {
    status: "idle",
    data: null,
    error: null,
    savedLocations: [],
    searchQuery: "",
    searchResults: [],
    searching: false,
  },
  NebulaRss: {
    status: "idle",
    feeds: [],
    items: [],
    fetchedAt: 0,
    error: null,
  },
  NebulaNewTab: {
    mode: "home",
    customUrl: "",
    effectiveUrl: "about:newtab",
  },""",
        "NebulaWeather: {",
        "Reducers.sys.mjs INITIAL_STATE",
    )

    replace_once(
        path,
        "export const reducers = {",
        """function NebulaWeather(prevState = INITIAL_STATE.NebulaWeather, action) {
  switch (action.type) {
    case at.NEBULA_WEATHER_UPDATE:
      return {
        ...prevState,
        status: action.data?.status || prevState.status,
        data:
          action.data?.data !== undefined ? action.data.data : prevState.data,
        error:
          action.data?.error !== undefined ? action.data.error : prevState.error,
        savedLocations:
          action.data?.savedLocations ?? prevState.savedLocations,
      };
    case at.NEBULA_WEATHER_SEARCH_RESULTS:
      return {
        ...prevState,
        searchQuery: action.data?.query ?? "",
        searchResults: action.data?.results ?? [],
        searching: Boolean(action.data?.searching),
      };
    default:
      return prevState;
  }
}

function NebulaRss(prevState = INITIAL_STATE.NebulaRss, action) {
  switch (action.type) {
    case at.NEBULA_RSS_UPDATE:
      return {
        ...prevState,
        status: action.data?.status || prevState.status,
        feeds: action.data?.feeds ?? prevState.feeds,
        items: action.data?.items ?? prevState.items,
        fetchedAt: action.data?.fetchedAt ?? prevState.fetchedAt,
        error:
          action.data?.error !== undefined ? action.data.error : prevState.error,
      };
    default:
      return prevState;
  }
}

function NebulaNewTab(prevState = INITIAL_STATE.NebulaNewTab, action) {
  switch (action.type) {
    case at.NEBULA_NEWTAB_SETTINGS_UPDATE:
      return {
        ...prevState,
        mode: action.data?.mode || "home",
        customUrl: action.data?.customUrl || "",
        effectiveUrl: action.data?.effectiveUrl || "about:newtab",
      };
    default:
      return prevState;
  }
}

export const reducers = {
  NebulaWeather,
  NebulaRss,
  NebulaNewTab,""",
        "function NebulaWeather(",
        "Reducers.sys.mjs Nebula reducers",
    )


def patch_activity_stream(src_dir: Path) -> None:
    path = src_dir / "browser" / "extensions" / "newtab" / "lib" / "ActivityStream.sys.mjs"

    replace_once(
        path,
        '  WeatherFeed: "resource://newtab/lib/WeatherFeed.sys.mjs",',
        """  NebulaNewTabSettingsFeed:
    "resource://newtab/lib/NebulaNewTabSettingsFeed.sys.mjs",
  NebulaRssFeed: "resource://newtab/lib/NebulaRssFeed.sys.mjs",
  NebulaWeatherFeed: "resource://newtab/lib/NebulaWeatherFeed.sys.mjs",
  WeatherFeed: "resource://newtab/lib/WeatherFeed.sys.mjs",""",
        "NebulaWeatherFeed:",
        "ActivityStream.sys.mjs ESM getters",
    )

    replace_once(
        path,
        "export const PREF_DEFAULT_VALUE_TOPSTORIES_ENABLED = true;",
        "export const PREF_DEFAULT_VALUE_TOPSTORIES_ENABLED = false;",
        "PREF_DEFAULT_VALUE_TOPSTORIES_ENABLED = false;",
        "ActivityStream.sys.mjs default topstories off",
    )

    replace_once(
        path,
        """  [
    "hideLogo",
    {
      title: "Hide the Firefox logo on new tab",
      value: false,
    },
  ],""",
        """  [
    "hideLogo",
    {
      title: "Hide the Nebula logo on new tab",
      value: true,
      allowSetFromContent: { type: "boolean" },
    },
  ],
  [
    "nebula.clockWeather.enabled",
    {
      title: "Show top-right clock and weather on Nebula New Tab",
      value: true,
      allowSetFromContent: { type: "boolean" },
    },
  ],
  [
    "nebula.rss.enabled",
    {
      title: "Show Japanese RSS news section on Nebula New Tab",
      value: true,
      allowSetFromContent: { type: "boolean" },
    },
  ],
  [
    "nebula.weather.provider",
    {
      title: "Weather provider id",
      value: "open-meteo",
    },
  ],
  [
    "nebula.weather.location",
    {
      title: "Stored weather location JSON",
      value: "",
    },
  ],
  [
    "nebula.weather.savedLocations",
    {
      title: "Saved weather locations JSON",
      value: "",
    },
  ],
  [
    "nebula.weather.cache",
    {
      title: "Cached weather response JSON",
      value: "",
    },
  ],
  [
    "nebula.rss.feeds",
    {
      title: "Configured RSS feeds JSON",
      value: "",
    },
  ],""",
        '"nebula.clockWeather.enabled"',
        "ActivityStream.sys.mjs Nebula prefs & hideLogo",
    )

    replace_once(
        path,
        """  [
    "widgets.marketGate.enabled",
    {
      title:
        "Applies widget region and locale gating. When false, widgets keep the defaults from before gating",
      value: true,
    },
  ],""",
        """  [
    "widgets.marketGate.enabled",
    {
      title:
        "Applies widget region and locale gating. When false, widgets keep the defaults from before gating",
      value: false,
    },
  ],""",
        'Applies widget region and locale gating. When false, widgets keep the defaults from before gating",\n      value: false,',
        "ActivityStream.sys.mjs disable widget marketGate",
    )

    replace_once(
        path,
        """  {
    name: "weatherfeed",
    factory: () => new lazy.WeatherFeed(),
    title: "Handles fetching and caching weather data",
    value: true,
  },""",
        """  {
    name: "weatherfeed",
    factory: () => new lazy.WeatherFeed(),
    title: "Handles fetching and caching weather data",
    value: true,
  },
  {
    name: "nebulaweatherfeed",
    factory: () => new lazy.NebulaWeatherFeed(),
    title: "Handles Nebula weather provider fetching and 30-min caching",
    value: true,
  },
  {
    name: "nebularssfeed",
    factory: () => new lazy.NebulaRssFeed(),
    title: "Handles Nebula Japanese RSS feed fetching and caching",
    value: true,
  },
  {
    name: "nebulanewtabsettingsfeed",
    factory: () => new lazy.NebulaNewTabSettingsFeed(),
    title: "Syncs Nebula New Tab URL mode with AboutNewTab",
    value: true,
  },""",
        'name: "nebulaweatherfeed"',
        "ActivityStream.sys.mjs register Nebula feeds",
    )


def patch_base_jsx(src_dir: Path) -> None:
    path = src_dir / "browser" / "extensions" / "newtab" / "content-src" / "components" / "Base" / "Base.jsx"

    replace_once(
        path,
        'import { Logo } from "content-src/components/Logo/Logo";',
        """import { Logo } from "content-src/components/Logo/Logo";
import { NebulaTopBar } from "content-src/components/Nebula/NebulaTopBar";
import { NebulaSettingsPanel } from "content-src/components/Nebula/NebulaSettingsPanel";
import { NebulaRssSection } from "content-src/components/Nebula/NebulaRssSection";""",
        "NebulaTopBar",
        "Base.jsx import Nebula components",
    )

    replace_once(
        path,
        """    this.state = {
      fixedSearch: false,
      colorMode: "",
      fixedNavStyle: {},
      wallpaperTheme: "",
      showDownloadHighlightOverride: null,
      visible: false,
      ...CLOSED_SUBPANELS,
    };""",
        """    this.state = {
      fixedSearch: false,
      colorMode: "",
      fixedNavStyle: {},
      wallpaperTheme: "",
      showDownloadHighlightOverride: null,
      visible: false,
      nebulaSettingsOpen: false,
      ...CLOSED_SUBPANELS,
    };
    this.toggleNebulaSettings = () =>
      this.setState(prev => ({
        nebulaSettingsOpen: !prev.nebulaSettingsOpen,
      }));
    this.closeNebulaSettings = () =>
      this.setState({ nebulaSettingsOpen: false });""",
        "nebulaSettingsOpen: false,",
        "Base.jsx Nebula settings state",
    )

    replace_once(
        path,
        """                {/* Widgets + content feed, in a band spanning all three columns
              on the row below the grid. See _Grid.scss. */}
                {contentFeed && (
                  <div className={bandClassName}>{contentFeed}</div>
                )}""",
        """                {/* Nebula Japanese RSS News section */}
                {prefs["nebula.rss.enabled"] !== false && (
                  <ErrorBoundary>
                    <NebulaRssSection
                      rssState={props.NebulaRss}
                      dispatch={this.props.dispatch}
                    />
                  </ErrorBoundary>
                )}
                {/* Widgets + content feed, in a band spanning all three columns
              on the row below the grid. See _Grid.scss. */}
                {contentFeed && (
                  <div className={bandClassName}>{contentFeed}</div>
                )}""",
        "<NebulaRssSection",
        "Base.jsx render NebulaRssSection",
    )

    replace_once(
        path,
        '            <ConfirmDialog />\n            <menu className="personalizeButtonWrapper nova-enabled">',
        """            <NebulaTopBar
              clockWeatherEnabled={prefs["nebula.clockWeather.enabled"] !== false}
              weatherState={props.NebulaWeather}
              dispatch={this.props.dispatch}
              settingsOpen={this.state.nebulaSettingsOpen}
              onToggleSettings={this.toggleNebulaSettings}
            />
            <NebulaSettingsPanel
              open={this.state.nebulaSettingsOpen}
              onClose={this.closeNebulaSettings}
              prefs={prefs}
              rssState={props.NebulaRss}
              newTabState={props.NebulaNewTab}
              setPref={this.setPref}
              dispatch={this.props.dispatch}
              onOpenWallpapers={this.openFromCustomizeButton}
              onOpenBrowserPreferences={this.openPreferences}
            />
            <ConfirmDialog />
            <menu className="personalizeButtonWrapper nova-enabled">""",
        "<NebulaTopBar",
        "Base.jsx render NebulaTopBar and NebulaSettingsPanel",
    )

    replace_once(
        path,
        "  Weather: state.Weather,\n}))(_Base);",
        """  Weather: state.Weather,
  NebulaWeather: state.NebulaWeather,
  NebulaRss: state.NebulaRss,
  NebulaNewTab: state.NebulaNewTab,
}))(_Base);""",
        "NebulaWeather: state.NebulaWeather,",
        "Base.jsx connect Nebula state",
    )


def patch_newtab_styles(src_dir: Path) -> None:
    classic_scss = (
        src_dir
        / "browser"
        / "extensions"
        / "newtab"
        / "content-src"
        / "styles"
        / "activity-stream.scss"
    )
    nova_scss = (
        src_dir
        / "browser"
        / "extensions"
        / "newtab"
        / "content-src"
        / "styles"
        / "nova"
        / "activity-stream.scss"
    )

    append_if_missing(
        classic_scss,
        '@import "../components/Nebula/Nebula";\n',
        'components/Nebula/Nebula',
        "classic activity-stream.scss",
    )
    append_if_missing(
        nova_scss,
        '@import "../../components/Nebula/Nebula";\n',
        'components/Nebula/Nebula',
        "nova activity-stream.scss",
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--source-dir", required=True)
    parser.add_argument("--overlay-dir", required=True)
    parser.add_argument("--l10n-dir", default="")
    args = parser.parse_args()

    src_dir = Path(args.source_dir).resolve()
    overlay_dir = Path(args.overlay_dir).resolve()
    l10n_dir = Path(args.l10n_dir).resolve() if args.l10n_dir else None

    copy_overlay(overlay_dir, src_dir)
    patch_firefox_js(src_dir)
    patch_about_newtab(src_dir)
    patch_home_startup_preferences(src_dir)
    patch_preferences_ftl(src_dir, l10n_dir)
    patch_newtab_actions(src_dir)
    patch_newtab_reducers(src_dir)
    patch_activity_stream(src_dir)
    patch_base_jsx(src_dir)
    patch_newtab_styles(src_dir)

    print("All Nebula Browser overlays and patches applied cleanly.")


if __name__ == "__main__":
    main()
