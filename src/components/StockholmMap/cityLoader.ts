import { buildCity, CityData, CityScene, heroCenters } from "./cityGeometry";
import {
  PackedScene,
  PackedStreets,
  unpackScene,
  unpackStreets
} from "./cityTransfer";
import type { CityJob } from "./cityWorker";
import { seedNav, WaterNav } from "./boatNav";
import { PathNet, seedLife } from "./life";
import { DeckOutline } from "./bridgeGeometry";
import { bakeStreets } from "./streetGeometry";
import { loadCityText } from "./MapPoster";
import { setLoadPhase } from "./loadPhase";

/*
 * Loads the city once: city.json's text (fetched early by the poster), parsed here for the
 * components that read the data, and built in two workers at the same time (cityWorker.ts): the
 * city's geometry in one, the street detail, the bridges' outline and the boats', cars' and
 * people's paths in the other. The page never freezes while the city builds. The paths go to
 * their caches (boatNav.ts, life.ts) keyed by this page's data. Without workers it all happens
 * here instead.
 */
interface Extras {
  streets: PackedStreets;
  bridgeOutline: DeckOutline;
  nav: WaterNav;
  lanes: PathNet;
  walks: PathNet;
}

function runJob(text: string, job: "city"): Promise<PackedScene>;
function runJob(text: string, job: "extras"): Promise<Extras>;
function runJob(text: string, job: CityJob) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./cityWorker.ts", import.meta.url), {
      type: "module"
    });
    worker.onmessage = (
      e: MessageEvent<
        { ok: true; result: unknown } | { ok: false; error: string }
      >
    ) => {
      worker.terminate();
      if (e.data.ok) resolve(e.data.result);
      else reject(new Error(e.data.error));
    };
    worker.onerror = e => {
      worker.terminate();
      reject(new Error(e.message || "the city build worker failed"));
    };
    worker.postMessage({ text, job });
  });
}

// Everything on this thread, if the workers can't run.
const buildHere = (data: CityData): CityScene => {
  const scene = buildCity(data);
  scene.streets = bakeStreets(
    data,
    heroCenters(data).map(([x, z]) => [x, -z])
  );
  return scene;
};

// In dev: the road surface should come cut into tiles (scripts/stockholm/split_roads.py), or it
// takes seconds to triangulate.
const warnIfUnsplit = (data: CityData) => {
  const heavy = data.roads.filter(rings => rings.length > 41).length;
  if (heavy)
    // eslint-disable-next-line no-console -- a dev-only hint for whoever edits the map data
    console.warn(
      `Stockholm map: ${heavy} road polygon(s) with more than 40 holes. ` +
        "Run python3 scripts/stockholm/split_roads.py (see scripts/stockholm/README.md)."
    );
};

let city: Promise<{ data: CityData; scene: CityScene }> | null = null;
export const loadCity = () => {
  city ??= loadCityText()
    .then(async text => {
      performance.mark("sm:build-start");
      // the loader's copy follows the two workers: streets first; once they're in, the buildings
      // if that worker is still busy
      setLoadPhase("streets");
      let cityDone = false;
      const cityJob = runJob(text, "city").then(r => {
        cityDone = true;
        return r;
      });
      const extrasJob = runJob(text, "extras").then(r => {
        if (!cityDone) setLoadPhase("buildings");
        return r;
      });
      const built = Promise.all([cityJob, extrasJob]);
      const data = JSON.parse(text) as CityData;
      if (import.meta.env.DEV) warnIfUnsplit(data);
      const scene = await built
        .then(([packed, extras]) => {
          const s = unpackScene(packed);
          s.streets = unpackStreets(extras.streets);
          s.bridgeOutline = extras.bridgeOutline;
          seedNav(data, extras.nav);
          seedLife(data, extras.lanes, extras.walks);
          return s;
        })
        .catch(() => buildHere(data));
      performance.mark("sm:build-end");
      setLoadPhase("wake");
      return { data, scene };
    })
    .catch(e => {
      city = null;
      throw e;
    });
  return city;
};
