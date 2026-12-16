/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import React, { useEffect, useState } from "react";
import { actionCreators as ac, actionTypes as at } from "common/Actions.mjs";

function ToggleRow({ label, description, checked, onChange, disabled = false }) {
  return (
    <label className={`nebula-sp-toggle-row${disabled ? " is-disabled" : ""}`}>
      <span className="nebula-sp-toggle-text">
        <span className="nebula-sp-toggle-label">{label}</span>
        {description && (
          <span className="nebula-sp-toggle-desc">{description}</span>
        )}
      </span>
      <input
        type="checkbox"
        className="nebula-sp-switch"
        checked={Boolean(checked)}
        disabled={disabled}
        onChange={e => onChange(e.target.checked)}
      />
    </label>
  );
}

export function NebulaSettingsPanel({
  open,
  onClose,
  prefs,
  rssState,
  newTabState,
  setPref,
  dispatch,
  onOpenWallpapers,
  onOpenBrowserPreferences,
}) {
  const [customUrlInput, setCustomUrlInput] = useState(
    newTabState?.customUrl || ""
  );
  const [rssUrlInput, setRssUrlInput] = useState("");
  const [rssNameInput, setRssNameInput] = useState("");

  useEffect(() => {
    setCustomUrlInput(newTabState?.customUrl || "");
  }, [newTabState?.customUrl]);

  useEffect(() => {
    if (!open) {
      return undefined;
    }
    dispatch(
      ac.AlsoToMain({ type: at.NEBULA_NEWTAB_SETTINGS_REQUEST })
    );
    const onKeyDown = e => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, onClose, dispatch]);

  if (!open) {
    return null;
  }

  const mode = newTabState?.mode || "home";
  const clockWeatherEnabled = prefs["nebula.clockWeather.enabled"] !== false;
  const topSitesEnabled = Boolean(prefs["feeds.topsites"]);
  const searchEnabled = Boolean(prefs.showSearch);
  const logoVisible = !prefs.hideLogo;
  const widgetsMasterEnabled = Boolean(prefs["widgets.enabled"]);
  const clocksEnabled = Boolean(prefs["widgets.clocks.enabled"]);
  const timerEnabled = Boolean(prefs["widgets.focusTimer.enabled"]);
  const listsEnabled = Boolean(prefs["widgets.lists.enabled"]);
  const wallpaperUserEnabled = Boolean(prefs["newtabWallpapers.user.enabled"]);
  const rssEnabled = prefs["nebula.rss.enabled"] !== false;
  const pocketEnabled = Boolean(prefs["feeds.section.topstories"]);
  const feeds = rssState?.feeds || [];

  const handleModeChange = nextMode => {
    dispatch(
      ac.AlsoToMain({
        type: at.NEBULA_NEWTAB_SET_PAGE,
        data: {
          mode: nextMode,
          customUrl: customUrlInput,
        },
      })
    );
  };

  const handleSaveCustomUrl = e => {
    e.preventDefault();
    dispatch(
      ac.AlsoToMain({
        type: at.NEBULA_NEWTAB_SET_PAGE,
        data: {
          mode: "custom",
          customUrl: customUrlInput,
        },
      })
    );
  };

  const handleOpenSelectedInCurrentTab = () => {
    dispatch(
      ac.AlsoToMain({
        type: at.NEBULA_NEWTAB_OPEN_URL,
      })
    );
  };

  const handleAddRssFeed = e => {
    e.preventDefault();
    if (!rssUrlInput.trim()) {
      return;
    }
    dispatch(
      ac.AlsoToMain({
        type: at.NEBULA_RSS_ADD_FEED,
        data: {
          url: rssUrlInput.trim(),
          name: rssNameInput.trim(),
        },
      })
    );
    setRssUrlInput("");
    setRssNameInput("");
  };

  return (
    <div className="nebula-sp-backdrop" onClick={onClose}>
      <aside
        className="nebula-settings-panel"
        role="dialog"
        aria-label="新しいタブの設定"
        onClick={e => e.stopPropagation()}
      >
        <div className="nebula-sp-header">
          <h2 className="nebula-sp-title">新しいタブの設定</h2>
          <button
            type="button"
            className="nebula-sp-close-btn"
            onClick={onClose}
            aria-label="閉じる"
          >
            ✕
          </button>
        </div>

        <div className="nebula-sp-body">
          <section className="nebula-sp-section">
            <h3 className="nebula-sp-section-title">新規タブで開くページ</h3>
            <select
              className="nebula-sp-select"
              value={mode}
              onChange={e => handleModeChange(e.target.value)}
              aria-label="新規タブで開くページ"
            >
              <option value="home">Nebula 標準ホーム</option>
              <option value="google">Google (https://www.google.com)</option>
              <option value="yahoo">Yahoo! JAPAN (https://www.yahoo.co.jp)</option>
              <option value="blank">空白ページ</option>
              <option value="custom">任意のカスタム URL</option>
            </select>

            {mode === "custom" && (
              <form className="nebula-sp-inline-form" onSubmit={handleSaveCustomUrl}>
                <input
                  type="url"
                  className="nebula-sp-input"
                  placeholder="https://example.com"
                  value={customUrlInput}
                  onChange={e => setCustomUrlInput(e.target.value)}
                />
                <button type="submit" className="nebula-sp-btn-primary">
                  保存
                </button>
              </form>
            )}

            <p className="nebula-sp-hint">
              次の新しいタブから反映されます。ブラウザの設定画面（ホーム）からいつでも「Nebula 標準ホーム」へ戻せます。
            </p>

            {mode !== "home" && (
              <button
                type="button"
                className="nebula-sp-btn-secondary"
                onClick={handleOpenSelectedInCurrentTab}
              >
                設定したページをこのタブで今すぐ開く
              </button>
            )}
          </section>

          <section className="nebula-sp-section">
            <h3 className="nebula-sp-section-title">表示項目</h3>
            <ToggleRow
              label="時計・天気"
              description="右上に現在時刻と天気を表示"
              checked={clockWeatherEnabled}
              onChange={v => setPref("nebula.clockWeather.enabled", v)}
            />
            <ToggleRow
              label="よく使うサイト"
              checked={topSitesEnabled}
              onChange={v => setPref("feeds.topsites", v)}
            />
            <ToggleRow
              label="検索バー"
              checked={searchEnabled}
              onChange={v => setPref("showSearch", v)}
            />
            <ToggleRow
              label="左上に Nebula ロゴを表示"
              checked={logoVisible}
              onChange={v => setPref("hideLogo", !v)}
            />
            <ToggleRow
              label="ウィジェット"
              description="世界時計・タイマー・タスクリスト等の表示"
              checked={widgetsMasterEnabled}
              onChange={v => setPref("widgets.enabled", v)}
            />
          </section>

          <section className="nebula-sp-section">
            <h3 className="nebula-sp-section-title">ウィジェット個別設定</h3>
            <ToggleRow
              label="世界時計"
              checked={clocksEnabled}
              disabled={!widgetsMasterEnabled}
              onChange={v => setPref("widgets.clocks.enabled", v)}
            />
            <ToggleRow
              label="ポモドーロタイマー"
              checked={timerEnabled}
              disabled={!widgetsMasterEnabled}
              onChange={v => setPref("widgets.focusTimer.enabled", v)}
            />
            <ToggleRow
              label="タスクリスト"
              checked={listsEnabled}
              disabled={!widgetsMasterEnabled}
              onChange={v => setPref("widgets.lists.enabled", v)}
            />
            <ToggleRow
              label="壁紙を表示"
              checked={wallpaperUserEnabled}
              onChange={v => setPref("newtabWallpapers.user.enabled", v)}
            />
            <button
              type="button"
              className="nebula-sp-btn-secondary"
              onClick={() => {
                onClose();
                onOpenWallpapers();
              }}
            >
              壁紙・背景を選択する…
            </button>
          </section>

          <section className="nebula-sp-section">
            <h3 className="nebula-sp-section-title">ニュース</h3>
            <ToggleRow
              label="日本語 RSS ニュース"
              description="日本のニュースや任意のRSSフィードを表示"
              checked={rssEnabled}
              onChange={v => setPref("nebula.rss.enabled", v)}
            />

            {rssEnabled && (
              <div className="nebula-sp-rss-box">
                <div className="nebula-sp-rss-list">
                  {feeds.map(feed => (
                    <div key={feed.id} className="nebula-sp-rss-item">
                      <label className="nebula-sp-rss-check">
                        <input
                          type="checkbox"
                          checked={Boolean(feed.enabled)}
                          onChange={() =>
                            dispatch(
                              ac.AlsoToMain({
                                type: at.NEBULA_RSS_TOGGLE_FEED,
                                data: { id: feed.id },
                              })
                            )
                          }
                        />
                        <span>{feed.name}</span>
                      </label>
                      {!feed.preset && (
                        <button
                          type="button"
                          className="nebula-sp-rss-del"
                          onClick={() =>
                            dispatch(
                              ac.AlsoToMain({
                                type: at.NEBULA_RSS_REMOVE_FEED,
                                data: { id: feed.id },
                              })
                            )
                          }
                          title="このRSSを削除"
                        >
                          削除
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <form className="nebula-sp-rss-add" onSubmit={handleAddRssFeed}>
                  <input
                    type="url"
                    className="nebula-sp-input"
                    placeholder="RSS / Atom URL を追加（https://...）"
                    value={rssUrlInput}
                    onChange={e => setRssUrlInput(e.target.value)}
                  />
                  <div className="nebula-sp-rss-add-row">
                    <input
                      type="text"
                      className="nebula-sp-input"
                      placeholder="表示名（任意）"
                      value={rssNameInput}
                      onChange={e => setRssNameInput(e.target.value)}
                    />
                    <button type="submit" className="nebula-sp-btn-primary">
                      追加
                    </button>
                  </div>
                </form>
                {rssState?.error && (
                  <div className="nebula-sp-error">{rssState.error}</div>
                )}
              </div>
            )}

            <ToggleRow
              label="Firefox おすすめ記事（海外含む）"
              description="標準のディスカバリー記事（日本語RSSと併用可）"
              checked={pocketEnabled}
              onChange={v => setPref("feeds.section.topstories", v)}
            />
          </section>
        </div>

        <div className="nebula-sp-footer">
          <button
            type="button"
            className="nebula-sp-btn-secondary nebula-sp-full-btn"
            onClick={() => {
              onClose();
              onOpenBrowserPreferences();
            }}
          >
            ブラウザの詳細設定を開く（言語・ホーム等）
          </button>
        </div>
      </aside>
    </div>
  );
}
