# JP Rent Map — SUUMO & LIFULL HOME'S Chrome Extension

Bilingual (**日本語 / English**) Chrome extension (Manifest V3) for comparing Japanese rental listings on **SUUMO** and **LIFULL HOME'S**.

## Features
- **Auto-expanding Floating Panel** on SUUMO & LIFULL HOME'S rental listing pages (isolated Shadow DOM, 1-click collapse).
- **Automatic Listing & Agency Extraction**: Rent, management fee, deposit (敷金), key money (礼金), initial move-in cost estimate, layout/area/age/structure, and real estate agency contact card (取扱店舗).
- **Fastest Commute Routing**: Switch between 🚃 Transit, 🚗 Driving, 🚲 Cycling, and 🚶 Walking (free OSRM + nearest station estimate + 1-click Google Maps link; optional Google Maps API Key for exact in-page transit schedules).
- **Full-Screen Map Comparison View**: Adjustable radius circle, OpenStreetMap & Japan GSI base maps, commute route drawing, live nearby living amenities via OpenStreetMap Overpass API (🛍️ Malls, 🛒 Supermarkets, 🏪 Convenience stores, 🚃 Stations, 💊 Pharmacy/Clinics), sorting, JSON backup/import.
- **Optional Gemini AI Analysis**: On-demand AI listing summary, pros, Japanese rental red flags & hidden cost checks, questions for agency, and multi-property comparison using the Gemini Interactions API (`gemini-helium` default).
- **100% Local Privacy**: All saved listings, destinations, and API keys stay in `chrome.storage.local` on your machine.

## Install in Chrome
1. Open Chrome and go to `chrome://extensions`
2. Enable **Developer mode** (top-right toggle)
3. Click **Load unpacked** (パッケージ化されていない拡張機能を読み込む)
4. Select this folder: `jp-rent-map-ext`
5. Pin **JP Rent Map** to your toolbar, set your destination (and optional Gemini / Google Maps API keys), then open any SUUMO or LIFULL HOME'S listing!
