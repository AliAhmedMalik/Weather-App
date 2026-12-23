# Weather City

Live weather for any city, set against the New York skyline.

**Live site:** https://aliahmedmalik.github.io/Weather-App/

- **Today:** current weather, the next 24 hours, 7 days, and detail cards (wind, UV, pressure, sun, humidity, visibility, cloud, rain, air quality)
- **Forecast:** pick a day to see its hours as temperature, rain, wind or humidity charts
- **Map:** rain radar, temperature, cloud and moving wind
- **Cities:** save favorites and compare them side by side
- **Settings:** dark or light theme, units, clock, start location and what to show

## Run it

No build step and nothing to install. The page uses JavaScript modules, so it needs a small local server rather than opening `index.html` directly:

```bash
npm start
```

Then open http://localhost:8000. Run the unit tests with `npm test` (Node 22 or newer).

## Data

| Source | Used for |
| --- | --- |
| [Open-Meteo](https://open-meteo.com/) | Forecast, air quality, city search, map layers |
| [US National Weather Service](https://www.weather.gov/documentation/services-web-api) | Official alerts, United States only |
| [RainViewer](https://www.rainviewer.com/api.html) | Rain radar |
| [CARTO](https://carto.com/attributions) and [OpenStreetMap](https://www.openstreetmap.org/copyright) | Base map |

None of these need an API key, so there is no secret in the code. They are free for non-commercial use; check their terms before using this commercially.

Outside the United States there is no open alert feed a static site can read. There, the app only shows notes taken from the forecast (such as strong gusts) and labels them as not official.

## Structure

```
index.html            page shell
css/                  base (tokens, backdrop), components, views
js/main.js            routing, loading, events
js/api.js             all requests, caching, error messages
js/store.js           state, settings, favorites, recent searches
js/weather.js         weather codes, scales, forecast notes
js/format.js          units, dates, time zones
js/atmosphere.js      rain, snow, mist and stars over the photo
js/components/        one file per part of the page
Images/               original artwork, plus lighter copies of the skyline
vendor/leaflet/       map library, loaded only when the map opens
```
