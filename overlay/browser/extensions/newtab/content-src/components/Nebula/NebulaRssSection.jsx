/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import React, { useEffect, useState } from "react";
import { actionCreators as ac, actionTypes as at } from "common/Actions.mjs";

function formatRelativeJa(ts) {
  if (!ts) {
    return "";
  }
  const diffMin = Math.max(0, Math.floor((Date.now() - ts) / 60000));
  if (diffMin < 1) {
    return "たった今";
  }
  if (diffMin < 60) {
    return `${diffMin}分前`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return `${diffHours}時間前`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `${diffDays}日前`;
}

export function NebulaRssSection({ rssState, dispatch }) {
  const [activeFilter, setActiveFilter] = useState("all");

  useEffect(() => {
    dispatch(
      ac.AlsoToMain({
        type: at.NEBULA_RSS_REQUEST,
        data: { force: false },
      })
    );
  }, [dispatch]);

  const feeds = (rssState?.feeds || []).filter(f => f.enabled);
  const allItems = rssState?.items || [];
  const visibleItems =
    activeFilter === "all"
      ? allItems
      : allItems.filter(item => item.feedId === activeFilter);

  return (
    <section className="nebula-rss-section" aria-label="日本語 RSS ニュース">
      <div className="nebula-rss-header">
        <div className="nebula-rss-title-group">
          <h2 className="nebula-rss-title">ニュース（RSS）</h2>
          <div className="nebula-rss-tabs" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={activeFilter === "all"}
              className={`nebula-rss-tab${activeFilter === "all" ? " is-active" : ""}`}
              onClick={() => setActiveFilter("all")}
            >
              すべて
            </button>
            {feeds.map(feed => (
              <button
                key={feed.id}
                type="button"
                role="tab"
                aria-selected={activeFilter === feed.id}
                className={`nebula-rss-tab${activeFilter === feed.id ? " is-active" : ""}`}
                onClick={() => setActiveFilter(feed.id)}
              >
                {feed.name}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          className="nebula-rss-refresh"
          onClick={() =>
            dispatch(
              ac.AlsoToMain({
                type: at.NEBULA_RSS_REQUEST,
                data: { force: true },
              })
            )
          }
          title="RSSを再読み込み"
        >
          ↻ 更新
        </button>
      </div>

      {rssState?.status === "loading" && visibleItems.length === 0 ? (
        <div className="nebula-rss-empty">ニュースを読み込み中…</div>
      ) : visibleItems.length === 0 ? (
        <div className="nebula-rss-empty">
          {rssState?.error ||
            "表示できる記事がありません。右上の設定ボタンからRSSフィードを選択・追加してください。"}
        </div>
      ) : (
        <div className="nebula-rss-grid">
          {visibleItems.slice(0, 12).map(item => (
            <a
              key={item.id}
              href={item.url}
              className="nebula-rss-card"
              rel="noopener noreferrer"
            >
              <div className="nebula-rss-card-meta">
                <span className="nebula-rss-badge">{item.feedName}</span>
                {item.publishedAt > 0 && (
                  <span className="nebula-rss-time">
                    {formatRelativeJa(item.publishedAt)}
                  </span>
                )}
              </div>
              <div className="nebula-rss-card-title">{item.title}</div>
              {item.excerpt && (
                <div className="nebula-rss-card-excerpt">{item.excerpt}</div>
              )}
            </a>
          ))}
        </div>
      )}
    </section>
  );
        }
