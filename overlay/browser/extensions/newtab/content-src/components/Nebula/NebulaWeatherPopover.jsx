/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import React, { useEffect, useRef, useState } from "react";
import { actionCreators as ac, actionTypes as at } from "common/Actions.mjs";
import { NebulaWeatherIcon } from "./NebulaWeatherIcons";

function pressureTrendMeta(trend) {
  switch (trend) {
    case "rising":
      return { arrow: "↑", label: "上昇傾向" };
    case "falling":
      return { arrow: "↓", label: "下降傾向" };
    default:
      return { arrow: "→", label: "安定" };
  }
}

function uvLevelLabel(uv) {
  if (typeof uv !== "number") {
    return "—";
  }
  if (uv < 3) {
    return "弱い";
  }
  if (uv < 6) {
    return "中程度";
  }
  if (uv < 8) {
    return "強い";
  }
  if (uv < 11) {
    return "非常に強い";
  }
  return "極端に強い";
}

function formatUpdatedTime(ts) {
  if (!ts) {
    return "";
  }
  try {
    return new Intl.DateTimeFormat("ja-JP", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(new Date(ts));
  } catch {
    return "";
  }
}

export function NebulaWeatherPopover({ weatherState, dispatch, onClose }) {
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const onKeyDown = e => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    const onPointerDown = e => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target) &&
        !e.target.closest?.(".nebula-weather-chip")
      ) {
        onClose();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onPointerDown);
    };
  }, [onClose]);

  useEffect(() => {
    if (searchOpen) {
      searchInputRef.current?.focus();
    }
  }, [searchOpen]);

  const data = weatherState?.data;
  const current = data?.current;
  const hourly = data?.hourly || [];
  const daily = data?.daily || [];
  const savedLocations = weatherState?.savedLocations || [];
  const searchResults = weatherState?.searchResults || [];
  const searching = Boolean(weatherState?.searching);

  const weekMin = daily.length
    ? Math.min(...daily.map(d => d.tempMin))
    : 0;
  const weekMax = daily.length
    ? Math.max(...daily.map(d => d.tempMax))
    : 30;
  const weekSpan = Math.max(1, weekMax - weekMin);

  const handleSearchSubmit = e => {
    e.preventDefault();
    if (!query.trim()) {
      return;
    }
    dispatch(
      ac.AlsoToMain({
        type: at.NEBULA_WEATHER_SEARCH,
        data: { query: query.trim() },
      })
    );
  };

  const handleSelectLocation = loc => {
    dispatch(
      ac.AlsoToMain({
        type: at.NEBULA_WEATHER_SET_LOCATION,
        data: loc,
      })
    );
    setSearchOpen(false);
    setQuery("");
  };

  const handleDetectLocation = () => {
    dispatch(
      ac.AlsoToMain({
        type: at.NEBULA_WEATHER_DETECT_LOCATION,
      })
    );
    setSearchOpen(false);
  };

  const handleForceRefresh = () => {
    dispatch(
      ac.AlsoToMain({
        type: at.NEBULA_WEATHER_REQUEST,
        data: { force: true },
      })
    );
  };

  const trend = pressureTrendMeta(current?.pressureTrend);

  return (
    <div
      ref={containerRef}
      className="nebula-weather-popover"
      role="dialog"
      aria-label="天気の詳細"
    >
      <div className="nebula-wp-header">
        <div className="nebula-wp-location-title">
          <span className="nebula-wp-pin" aria-hidden="true">
            {data?.location?.source === "auto" ? "◎" : "◉"}
          </span>
          <span className="nebula-wp-city">
            {data?.location?.name || "東京"}
          </span>
          {data?.location?.admin1 &&
            data.location.admin1 !== data.location.name && (
              <span className="nebula-wp-region">{data.location.admin1}</span>
            )}
        </div>
        <div className="nebula-wp-actions">
          <button
            type="button"
            className="nebula-wp-icon-btn"
            onClick={handleDetectLocation}
            title="現在地を自動取得"
          >
            現在地
          </button>
          <button
            type="button"
            className="nebula-wp-icon-btn"
            onClick={() => setSearchOpen(v => !v)}
            title="都市を検索・変更"
          >
            都市変更
          </button>
          <button
            type="button"
            className="nebula-wp-icon-btn"
            onClick={handleForceRefresh}
            title="最新の天気を再取得"
            aria-label="更新"
          >
            ↻
          </button>
        </div>
      </div>

      {searchOpen && (
        <div className="nebula-wp-search-box">
          <form className="nebula-wp-search-form" onSubmit={handleSearchSubmit}>
            <input
              ref={searchInputRef}
              type="text"
              className="nebula-wp-search-input"
              placeholder="都市名を入力（例: 大阪、札幌、Tokyo）"
              value={query}
              onChange={e => setQuery(e.target.value)}
            />
            <button type="submit" className="nebula-wp-search-submit">
              検索
            </button>
          </form>

          {searching && (
            <div className="nebula-wp-search-hint">検索中…</div>
          )}

          {!searching && searchResults.length > 0 && (
            <ul className="nebula-wp-search-results">
              {searchResults.map((loc, idx) => (
                <li key={`${loc.latitude}-${loc.longitude}-${idx}`}>
                  <button
                    type="button"
                    className="nebula-wp-result-btn"
                    onClick={() => handleSelectLocation(loc)}
                  >
                    <span className="nebula-wp-result-name">{loc.name}</span>
                    <span className="nebula-wp-result-sub">
                      {[loc.admin1, loc.country].filter(Boolean).join(" / ")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}

          {savedLocations.length > 0 && (
            <div className="nebula-wp-saved">
              <div className="nebula-wp-saved-label">保存済みの都市</div>
              <div className="nebula-wp-saved-chips">
                {savedLocations.map((loc, idx) => (
                  <button
                    key={`${loc.name}-${idx}`}
                    type="button"
                    className="nebula-wp-saved-chip"
                    onClick={() => handleSelectLocation(loc)}
                  >
                    {loc.name}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {!current ? (
        <div className="nebula-wp-empty">
          {weatherState?.status === "error"
            ? weatherState.error || "天気データを取得できませんでした"
            : "天気データを読み込み中…"}
        </div>
      ) : (
        <>
          <div className="nebula-wp-hero">
            <div className="nebula-wp-hero-main">
              <NebulaWeatherIcon iconKey={current.iconKey} size={46} />
              <div className="nebula-wp-temp">{current.temperature}°</div>
            </div>
            <div className="nebula-wp-hero-meta">
              <div className="nebula-wp-condition">
                {current.conditionLabel}
              </div>
              <div className="nebula-wp-hl">
                最高 {current.highTemp}° / 最低 {current.lowTemp}°
              </div>
              <div className="nebula-wp-feels">
                体感 {current.apparentTemperature}°
              </div>
            </div>
          </div>

          <section className="nebula-wp-card">
            <div className="nebula-wp-card-title">1時間ごとの予報（24時間）</div>
            <div className="nebula-wp-hourly-strip">
              {hourly.map((h, idx) => (
                <div
                  key={h.timeIso || idx}
                  className={`nebula-wp-hour-col${idx === 0 ? " is-now" : ""}`}
                >
                  <span className="nebula-wp-hour-label">{h.hourLabel}</span>
                  <NebulaWeatherIcon iconKey={h.iconKey} size={22} />
                  <span className="nebula-wp-hour-precip">
                    {h.precipProbability >= 10 ? `${h.precipProbability}%` : ""}
                  </span>
                  <span className="nebula-wp-hour-temp">{h.temperature}°</span>
                </div>
              ))}
            </div>
          </section>

          <section className="nebula-wp-card">
            <div className="nebula-wp-card-title">7日間の予報</div>
            <div className="nebula-wp-daily-list">
              {daily.map((d, idx) => {
                const leftPct = ((d.tempMin - weekMin) / weekSpan) * 100;
                const widthPct = Math.max(
                  8,
                  ((d.tempMax - d.tempMin) / weekSpan) * 100
                );
                const curPct =
                  idx === 0
                    ? Math.min(
                        100,
                        Math.max(
                          0,
                          ((current.temperature - weekMin) / weekSpan) * 100
                        )
                      )
                    : null;

                return (
                  <div key={d.dateIso || idx} className="nebula-wp-day-row">
                    <span className="nebula-wp-day-label">{d.dayLabel}</span>
                    <div className="nebula-wp-day-icon-wrap">
                      <NebulaWeatherIcon iconKey={d.iconKey} size={20} />
                      <span className="nebula-wp-day-precip">
                        {d.precipProbabilityMax >= 20
                          ? `${d.precipProbabilityMax}%`
                          : ""}
                      </span>
                    </div>
                    <span className="nebula-wp-day-low">{d.tempMin}°</span>
                    <div className="nebula-wp-range-track">
                      <div
                        className="nebula-wp-range-fill"
                        style={{
                          left: `${leftPct}%`,
                          width: `${widthPct}%`,
                        }}
                      />
                      {curPct !== null && (
                        <span
                          className="nebula-wp-range-dot"
                          style={{ left: `${curPct}%` }}
                        />
                      )}
                    </div>
                    <span className="nebula-wp-day-high">{d.tempMax}°</span>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="nebula-wp-metrics-grid">
            <div className="nebula-wp-metric-tile">
              <div className="nebula-wp-metric-label">気圧</div>
              <div className="nebula-wp-metric-value">
                {current.pressureMsl} <small>hPa</small>
              </div>
              <div className="nebula-wp-metric-sub">
                {trend.arrow} {trend.label}
              </div>
            </div>

            <div className="nebula-wp-metric-tile">
              <div className="nebula-wp-metric-label">湿度</div>
              <div className="nebula-wp-metric-value">
                {current.humidity}
                <small>%</small>
              </div>
              <div className="nebula-wp-metric-sub">
                {current.dewPoint !== null
                  ? `露点 ${current.dewPoint}°`
                  : "相対湿度"}
              </div>
            </div>

            <div className="nebula-wp-metric-tile">
              <div className="nebula-wp-metric-label">風</div>
              <div className="nebula-wp-metric-value">
                {current.windSpeed} <small>km/h</small>
              </div>
              <div className="nebula-wp-metric-sub">
                風向 {current.windDirectionLabel}
              </div>
            </div>

            <div className="nebula-wp-metric-tile">
              <div className="nebula-wp-metric-label">UV / 視程</div>
              <div className="nebula-wp-metric-value">
                {current.uvIndex !== null ? `UV ${current.uvIndex}` : "—"}
              </div>
              <div className="nebula-wp-metric-sub">
                {uvLevelLabel(current.uvIndex)}
                {current.visibilityKm !== null
                  ? ` ・ 視程 ${current.visibilityKm}km`
                  : ""}
              </div>
            </div>
          </div>

          <div className="nebula-wp-footer">
            <span>データ: {data.providerLabel || "Open-Meteo"}</span>
            <span>
              {data.fetchedAt ? `${formatUpdatedTime(data.fetchedAt)} 更新` : ""}
            </span>
          </div>
        </>
      )}
    </div>
  );
}
