/*
 * Builds the city off the page's main thread (see cityLoader.ts). The page starts two of these and
 * sends each city.json's text with a job, so the two halves build side by side:
 * - "city": buildCity (cityGeometry.ts): the buildings, the ground layers, trees and roof props;
 * - "extras": the street detail at its default settings and the bridges' deck outline
 *   (streetGeometry.ts, bridgeGeometry.ts), the boats' water graph (boatNav.ts) and the cars' and
 *   people's paths (life.ts).
 * Everything comes back as transferred typed arrays (cityTransfer.ts), nothing copied.
 */
import { buildCity, CityData, heroCenters } from "./cityGeometry";
import { buffersIn, packScene, packStreets } from "./cityTransfer";
import { bakeStreets, streetNet } from "./streetGeometry";
import { deckOutline } from "./bridgeGeometry";
import { buildWaterNav } from "./boatNav";
import { laneNet, peopleNet } from "./life";

export type CityJob = "city" | "extras";

const post = (
  self as unknown as {
    postMessage: (m: unknown, transfer?: Transferable[]) => void;
  }
).postMessage.bind(self);

const extras = (data: CityData) => {
  // the workplaces in map meters, for the street trees round them
  const centers = heroCenters(data).map(([x, z]) => [x, -z]);
  const streets = packStreets(bakeStreets(data, centers));
  const out = {
    streets: streets.packed,
    bridgeOutline: deckOutline(streetNet(data)),
    nav: buildWaterNav(data),
    lanes: laneNet(data),
    walks: peopleNet(data)
  };
  return { out, transfer: [...buffersIn(out)] };
};

self.onmessage = (e: MessageEvent<{ text: string; job: CityJob }>) => {
  try {
    const data = JSON.parse(e.data.text) as CityData;
    if (e.data.job === "city") {
      const { packed, transfer } = packScene(buildCity(data));
      post({ ok: true, result: packed }, transfer);
    } else {
      const { out, transfer } = extras(data);
      post({ ok: true, result: out }, transfer);
    }
  } catch (err) {
    post({
      ok: false,
      error: err instanceof Error ? err.message : String(err)
    });
  }
};
