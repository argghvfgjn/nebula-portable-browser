/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import {
  clearTimeout,
  setTimeout,
} from "resource://gre/modules/Timer.sys.mjs";
import {
  actionCreators as ac,
  actionTypes as at,
} from "resource://newtab/common/Actions.mjs";

const PREF_BRANCH = "browser.newtabpage.activity-stream.";
const PREF_RSS_FEEDS = `${PREF_BRANCH}nebula.rss.feeds`;
const CACHE_TTL_MS = 30 * 60 * 1000;

export const DEFAULT_RSS_FEEDS = [
  {
    id: "nhk-main",
    name: "NHK ニュース",
    url: "https://www.nhk.or.jp/rss/news/cat0.xml",
    enabled: true,
    preset: true,
  },
  {
    id: "yahoo-top",
    name: "Yahoo!ニュース",
    url: "https://news.yahoo.co.jp/rss/topics/top-picks.xml",
    enabled: true,
    preset: true,
  },
  {
    id: "itmedia-news",
    name: "ITmedia NEWS",
    url: "https://rss.itmedia.co.jp/rss/2.0/news_bursts.xml",
    enabled: false,
    preset: true,
  },
  {
    id: "gigazine",
    name: "GIGAZINE",
    url: "https://gigazine.net/news/rss_2.0/",
    enabled: false,
    preset: true,
  },
];

function decodeXmlEntities(str) {
  return String(str || "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return "";
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return "";
      }
    })
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function stripTags(str) {
  return decodeXmlEntities(str)
    .replace(/<[^>]*>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function sanitizeHttpUrl(raw) {
  try {
    const u = new URL(String(raw || "").trim());
    if (u.protocol === "http:" || u.protocol === "https:") {
      return u.href;
    }
  } catch {
    // ignore invalid URL
  }
  return "";
}

function extractTagContent(block, tagNames) {
  for (const tag of tagNames) {
    const re = new RegExp(
      `<(?:[a-zA-Z0-9_-]+:)?${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:[a-zA-Z0-9_-]+:)?${tag}>`,
      "i"
    );
    const m = block.match(re);
    if (m && m[1]) {
      return m[1].trim();
    }
  }
  return "";
}

function extractAtomLink(block) {
  const alt = block.match(
    /<link\b[^>]*rel=["']alternate["'][^>]*href=["']([^"']+)["'][^>]*\/?>/i
  );
  if (alt?.[1]) {
    return decodeXmlEntities(alt[1]);
  }
  const any = block.match(/<link\b[^>]*href=["']([^"']+)["'][^>]*\/?>/i);
  if (any?.[1]) {
    return decodeXmlEntities(any[1]);
  }
  return decodeXmlEntities(extractTagContent(block, ["link"]));
}

function parseRssOrAtom(xmlText, feedMeta) {
  const items = [];
  const raw = String(xmlText || "");

  const isAtom = /<feed[\s>]/i.test(raw) && /<entry[\s>]/i.test(raw);
  const blockRegex = isAtom
    ? /<entry\b[\s\S]*?<\/entry>/gi
    : /<item\b[\s\S]*?<\/item>/gi;

  let match;
  while ((match = blockRegex.exec(raw)) !== null && items.length < 15) {
    const block = match[0];
    const title = stripTags(extractTagContent(block, ["title"]));
    const rawLink = isAtom
      ? extractAtomLink(block)
      : decodeXmlEntities(extractTagContent(block, ["link", "guid"]));
    const url = sanitizeHttpUrl(rawLink);
    if (!title || !url) {
      continue;
    }
    const pubDateStr = stripTags(
      extractTagContent(block, ["pubDate", "updated", "published", "date"])
    );
    const parsedTime = pubDateStr ? Date.parse(pubDateStr) : NaN;
    const excerpt = stripTags(
      extractTagContent(block, ["description", "summary", "content"])
    ).slice(0, 110);

    items.push({
      id: `${feedMeta.id}:${url}`,
      feedId: feedMeta.id,
      feedName: feedMeta.name,
      title,
      url,
      excerpt,
      publishedAt: Number.isFinite(parsedTime) ? parsedTime : 0,
    });
  }
  return items;
}

async function fetchFeedText(url, timeoutMs = 10000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
      headers: {
        Accept:
          "application/rss+xml, application/atom+xml, application/xml, text/xml, */*",
      },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status}`);
    }
    return await res.text();
  } finally {
    clearTimeout(timer);
  }
}

export class NebulaRssFeed {
  constructor() {
    this._items = [];
    this._fetchedAt = 0;
    this._inFlight = null;
  }

  _getFeeds() {
    try {
      const raw = Services.prefs.getStringPref(PREF_RSS_FEEDS, "");
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) {
          return parsed;
        }
      }
    } catch {
      // fall through to defaults
    }
    return DEFAULT_RSS_FEEDS.map(f => ({ ...f }));
  }

  _saveFeeds(feeds) {
    try {
      Services.prefs.setStringPref(PREF_RSS_FEEDS, JSON.stringify(feeds));
    } catch (e) {
      console.error("NebulaRssFeed: failed to save feeds", e);
    }
  }

  _broadcast(status = "ready", error = null) {
    this.store?.dispatch(
      ac.BroadcastToContent({
        type: at.NEBULA_RSS_UPDATE,
        data: {
          status,
          feeds: this._getFeeds(),
          items: this._items,
          fetchedAt: this._fetchedAt,
          error,
        },
      })
    );
  }

  async fetchAll(force = false) {
    const enabled = this.store?.getState()?.Prefs?.values?.[
      "nebula.rss.enabled"
    ];
    if (enabled === false && !force) {
      this._broadcast("idle", null);
      return;
    }

    const now = Date.now();
    if (!force && this._fetchedAt && now - this._fetchedAt < CACHE_TTL_MS) {
      this._broadcast("ready", null);
      return;
    }

    if (this._inFlight && !force) {
      return this._inFlight;
    }

    const activeFeeds = this._getFeeds().filter(f => f.enabled);
    if (!activeFeeds.length) {
      this._items = [];
      this._fetchedAt = now;
      this._broadcast("ready", null);
      return;
    }

    this._broadcast("loading", null);

    this._inFlight = (async () => {
      try {
        const settled = await Promise.allSettled(
          activeFeeds.map(async feed => {
            const xml = await fetchFeedText(feed.url);
            return parseRssOrAtom(xml, feed);
          })
        );

        const seen = new Set();
        const merged = [];
        for (const res of settled) {
          if (res.status === "fulfilled" && Array.isArray(res.value)) {
            for (const item of res.value) {
              if (!seen.has(item.url)) {
                seen.add(item.url);
                merged.push(item);
              }
            }
          }
        }

        merged.sort((a, b) => (b.publishedAt || 0) - (a.publishedAt || 0));
        this._items = merged.slice(0, 30);
        this._fetchedAt = Date.now();
        this._broadcast(
          "ready",
          merged.length ? null : "記事を取得できませんでした"
        );
      } catch (e) {
        console.error("NebulaRssFeed: fetchAll failed", e);
        this._broadcast("error", "RSSフィードの取得に失敗しました");
      } finally {
        this._inFlight = null;
      }
    })();

    return this._inFlight;
  }

  async toggleFeed(id) {
    const feeds = this._getFeeds().map(f =>
      f.id === id ? { ...f, enabled: !f.enabled } : f
    );
    this._saveFeeds(feeds);
    await this.fetchAll(true);
  }

  async addFeed(rawUrl, rawName) {
    const url = sanitizeHttpUrl(rawUrl);
    if (!url) {
      this._broadcast("ready", "有効な http:// または https:// URL を入力してください");
      return;
    }
    const feeds = this._getFeeds();
    if (feeds.some(f => f.url === url)) {
      this._broadcast("ready", "その RSS URL は既に登録されています");
      return;
    }
    let name = String(rawName || "").trim();
    if (!name) {
      try {
        name = new URL(url).hostname.replace(/^www\./, "");
      } catch {
        name = "カスタムRSS";
      }
    }
    feeds.push({
      id: `custom-${Date.now()}`,
      name,
      url,
      enabled: true,
      preset: false,
    });
    this._saveFeeds(feeds);
    await this.fetchAll(true);
  }

  async removeFeed(id) {
    const feeds = this._getFeeds().filter(f => f.id !== id || f.preset);
    this._saveFeeds(feeds);
    await this.fetchAll(true);
  }

  onAction(action) {
    switch (action.type) {
      case at.INIT:
        this.fetchAll(false);
        break;
      case at.NEBULA_RSS_REQUEST:
        this.fetchAll(Boolean(action.data?.force));
        break;
      case at.NEBULA_RSS_TOGGLE_FEED:
        this.toggleFeed(action.data?.id);
        break;
      case at.NEBULA_RSS_ADD_FEED:
        this.addFeed(action.data?.url, action.data?.name);
        break;
      case at.NEBULA_RSS_REMOVE_FEED:
        this.removeFeed(action.data?.id);
        break;
      case at.PREF_CHANGED:
        if (action.data?.name === "nebula.rss.enabled" && action.data?.value) {
          this.fetchAll(false);
        }
        break;
    }
  }
}
