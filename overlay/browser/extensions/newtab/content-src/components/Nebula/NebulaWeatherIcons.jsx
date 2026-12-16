/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import React from "react";

export function NebulaWeatherIcon({ iconKey = "partly-cloudy-day", size = 24 }) {
  const s = { width: size, height: size, flexShrink: 0 };

  switch (iconKey) {
    case "clear-day":
      return (
        <svg viewBox="0 0 32 32" style={s} aria-hidden="true">
          <defs>
            <linearGradient id="nw-sun" x1="6" y1="6" x2="26" y2="26" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#fde047" />
              <stop offset="100%" stopColor="#f59e0b" />
            </linearGradient>
          </defs>
          <circle cx="16" cy="16" r="7" fill="url(#nw-sun)" />
          <g stroke="#fbbf24" strokeWidth="2.2" strokeLinecap="round">
            <line x1="16" y1="3.5" x2="16" y2="6.2" />
            <line x1="16" y1="25.8" x2="16" y2="28.5" />
            <line x1="3.5" y1="16" x2="6.2" y2="16" />
            <line x1="25.8" y1="16" x2="28.5" y2="16" />
            <line x1="7.2" y1="7.2" x2="9.1" y2="9.1" />
            <line x1="22.9" y1="22.9" x2="24.8" y2="24.8" />
            <line x1="24.8" y1="7.2" x2="22.9" y2="9.1" />
            <line x1="9.1" y1="22.9" x2="7.2" y2="24.8" />
          </g>
        </svg>
      );

    case "clear-night":
      return (
        <svg viewBox="0 0 32 32" style={s} aria-hidden="true">
          <path
            d="M21.5 21.8A9.5 9.5 0 0 1 11.2 8.1a9.5 9.5 0 1 0 13.7 13.7 9.4 9.4 0 0 1-3.4 0Z"
            fill="#93c5fd"
          />
          <circle cx="23.5" cy="9.5" r="1.4" fill="#fde68a" />
          <circle cx="19.5" cy="6.5" r="1" fill="#fde68a" />
        </svg>
      );

    case "partly-cloudy-day":
      return (
        <svg viewBox="0 0 32 32" style={s} aria-hidden="true">
          <circle cx="12.5" cy="12" r="5.5" fill="#fbbf24" />
          <path
            d="M11 24.5h12.2a4.8 4.8 0 0 0 .8-9.5 6.3 6.3 0 0 0-12.1-1.6A4.5 4.5 0 0 0 11 24.5Z"
            fill="#e2e8f0"
          />
        </svg>
      );

    case "partly-cloudy-night":
      return (
        <svg viewBox="0 0 32 32" style={s} aria-hidden="true">
          <path
            d="M15.8 14.2A5.8 5.8 0 0 1 10.6 7a5.8 5.8 0 1 0 7.7 7.6 5.8 5.8 0 0 1-2.5-.4Z"
            fill="#93c5fd"
          />
          <path
            d="M11 24.5h12.2a4.8 4.8 0 0 0 .8-9.5 6.3 6.3 0 0 0-12.1-1.6A4.5 4.5 0 0 0 11 24.5Z"
            fill="#cbd5e1"
          />
        </svg>
      );

    case "fog":
      return (
        <svg viewBox="0 0 32 32" style={s} aria-hidden="true">
          <path
            d="M9.5 18h13a4.3 4.3 0 0 0 .7-8.5 5.6 5.6 0 0 0-10.8-1.4A4 4 0 0 0 9.5 18Z"
            fill="#cbd5e1"
          />
          <g stroke="#94a3b8" strokeWidth="2.1" strokeLinecap="round">
            <line x1="7" y1="22" x2="25" y2="22" />
            <line x1="10" y1="26" x2="22" y2="26" />
          </g>
        </svg>
      );

    case "drizzle":
    case "rain":
    case "heavy-rain":
      return (
        <svg viewBox="0 0 32 32" style={s} aria-hidden="true">
          <path
            d="M9.2 19h13.5a4.5 4.5 0 0 0 .7-8.9 5.9 5.9 0 0 0-11.3-1.5A4.2 4.2 0 0 0 9.2 19Z"
            fill="#cbd5e1"
          />
          <g stroke="#38bdf8" strokeWidth="2.1" strokeLinecap="round">
            <line x1="11.5" y1="22" x2="10" y2="26.5" />
            <line x1="16.5" y1="22" x2="15" y2="26.5" />
            <line x1="21.5" y1="22" x2="20" y2="26.5" />
          </g>
        </svg>
      );

    case "snow":
      return (
        <svg viewBox="0 0 32 32" style={s} aria-hidden="true">
          <path
            d="M9.2 19h13.5a4.5 4.5 0 0 0 .7-8.9 5.9 5.9 0 0 0-11.3-1.5A4.2 4.2 0 0 0 9.2 19Z"
            fill="#e2e8f0"
          />
          <circle cx="11.5" cy="24" r="1.8" fill="#bae6fd" />
          <circle cx="16.5" cy="25.5" r="1.8" fill="#bae6fd" />
          <circle cx="21.5" cy="23.5" r="1.8" fill="#bae6fd" />
        </svg>
      );

    case "thunderstorm":
      return (
        <svg viewBox="0 0 32 32" style={s} aria-hidden="true">
          <path
            d="M9.2 18.5h13.5a4.5 4.5 0 0 0 .7-8.9 5.9 5.9 0 0 0-11.3-1.5A4.2 4.2 0 0 0 9.2 18.5Z"
            fill="#94a3b8"
          />
          <path d="M17.5 18.5 13 24h3.5l-1.3 4.8L20.5 22h-3.6l.6-3.5Z" fill="#fbbf24" />
        </svg>
      );

    case "cloudy":
    default:
      return (
        <svg viewBox="0 0 32 32" style={s} aria-hidden="true">
          <path
            d="M9.5 23h13.2a4.8 4.8 0 0 0 .8-9.5 6.3 6.3 0 0 0-12.1-1.6A4.5 4.5 0 0 0 9.5 23Z"
            fill="#cbd5e1"
          />
        </svg>
      );
  }
}
