/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import React, { useEffect, useState } from "react";
import { actionCreators as ac, actionTypes as at } from "common/Actions.mjs";
import { NebulaWeatherIcon } from "./NebulaWeatherIcons";
import { NebulaWeatherPopover } from "./NebulaWeatherPopover";

function formatClock(date) {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function formatDateTooltip(date) {
  try {
    return new Intl.DateTimeFormat("ja-JP", {
      year: "numeric",
      month: "long",
      day: "numeric",
      weekday: "short",
    }).format(date);
  } catch {
    return "";
  }
}

export function NebulaTopBar({
  clockWeatherEnabled,
  weatherState,
  dispatch,
  onToggleSettings,
  settingsOpen,
}) {
  const [now, setNow] = useState(() => new Date());
  const [weatherOpen, setWeatherOpen] = useState(false);

  useEffect(() => {
    const id = setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    if (clockWeatherEnabled) {
      dispatch(
        ac.AlsoToMain({
          type: at.NEBULA_WEATHER_REQUEST,
          data: { force: false },
        })
      );
    }
  }, [clockWeatherEnabled, dispatch]);

  const current = weatherState?.data?.current;
  const cityName = weatherState?.data?.location?.name || "";

  return (
    <div className="nebula-topbar-wrapper">
      <div className="nebula-topbar" role="region" aria-label="時計・天気・設定">
        {clockWeatherEnabled && (
          <>
            <div
              className="nebula-clock-pill"
              title={formatDateTooltip(now)}
              aria-label={`現在時刻 ${formatClock(now)}`}
            >
              {formatClock(now)}
            </div>

            <button
              type="button"
              className={`nebula-weather-chip${weatherOpen ? " is-open" : ""}`}
              onClick={() => setWeatherOpen(v => !v)}
              aria-expanded={weatherOpen}
              aria-haspopup="dialog"
              title={
                current
                  ? `${cityName} ${current.conditionLabel} ${current.temperature}°C（クリックで詳細）`
                  : "天気詳細を開く"
              }
            >
              <NebulaWeatherIcon
                iconKey={current?.iconKey || "partly-cloudy-day"}
                size={18}
              />
              <span className="nebula-weather-chip-temp">
                {current ? `${current.temperature}°` : "--°"}
              </span>
              {cityName && (
                <span className="nebula-weather-chip-city">{cityName}</span>
              )}
            </button>
          </>
        )}

        <button
          type="button"
          className={`nebula-gear-btn${settingsOpen ? " is-open" : ""}`}
          onClick={() => {
            setWeatherOpen(false);
            onToggleSettings();
          }}
          aria-expanded={settingsOpen}
          aria-label="新しいタブの設定"
          title="新しいタブの設定"
        >
          <svg viewBox="0 0 20 20" width="17" height="17" fill="none" aria-hidden="true">
            <path
              d="M10 12.6a2.6 2.6 0 1 0 0-5.2 2.6 2.6 0 0 0 0 5.2Z"
              stroke="currentColor"
              strokeWidth="1.6"
            />
            <path
              d="M16.2 10c0-.4-.04-.78-.1-1.15l1.6-1.25a.45.45 0 0 0 .1-.58l-1.52-2.63a.45.45 0 0 0-.55-.2l-1.88.76a6.4 6.4 0 0 0-1.98-1.15l-.28-2A.45.45 0 0 0 11.24 1.4H8.2a.45.45 0 0 0-.45.38l-.28 2a6.4 6.4 0 0 0-1.98 1.15l-1.88-.76a.45.45 0 0 0-.55.2L1.54 7a.45.45 0 0 0 .1.58l1.6 1.25a6.6 6.6 0 0 0 0 2.3l-1.6 1.25a.45.45 0 0 0-.1.58l1.52 2.63a.45.45 0 0 0 .55.2l1.88-.76c.6.48 1.27.87 1.98 1.15l.28 2a.45.45 0 0 0 .45.38h3.04a.45.45 0 0 0 .45-.38l.28-2c.71-.28 1.38-.67 1.98-1.15l1.88.76a.45.45 0 0 0 .55-.2l1.52-2.63a.45.45 0 0 0-.1-.58l-1.6-1.25c.06-.37.1-.75.1-1.15Z"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </div>

      {clockWeatherEnabled && weatherOpen && (
        <NebulaWeatherPopover
          weatherState={weatherState}
          dispatch={dispatch}
          onClose={() => setWeatherOpen(false)}
        />
      )}
    </div>
  );
}
