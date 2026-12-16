/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this file,
 * You can obtain one at http://mozilla.org/MPL/2.0/. */

import React from "react";

function Logo() {
  return (
    <h1 className="logo-and-wordmark-wrapper">
      <div className="nebula-brand-logo" role="img" aria-label="Nebula">
        <svg
          className="nebula-brand-logo-mark"
          viewBox="0 0 64 64"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <linearGradient
              id="nebula-logo-grad"
              x1="8"
              y1="6"
              x2="56"
              y2="58"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#38bdf8" />
              <stop offset="50%" stopColor="#6366f1" />
              <stop offset="100%" stopColor="#a855f7" />
            </linearGradient>
          </defs>
          <rect x="4" y="4" width="56" height="56" rx="16" fill="url(#nebula-logo-grad)" />
          <ellipse
            cx="32"
            cy="32"
            rx="20"
            ry="9"
            transform="rotate(-24 32 32)"
            stroke="#ffffff"
            strokeOpacity="0.88"
            strokeWidth="2.8"
          />
          <circle cx="32" cy="32" r="7.5" fill="#ffffff" />
          <circle cx="48" cy="24" r="3" fill="#bae6fd" />
        </svg>
        <span className="nebula-brand-logo-text">Nebula</span>
      </div>
    </h1>
  );
}

export { Logo };
