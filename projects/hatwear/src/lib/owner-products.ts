/**
 * The store's own collections (Classic Snapbacks, Team Beanies) as catalog
 * products, so they can go in the bag and through checkout. Client-safe: no
 * filesystem access. Photos follow the fixed folder layout under /public.
 *
 * A collection is only buyable online when it has a price. Mark a single
 * item `"soldOut": true` in its JSON file to stop online sales of it.
 */
import snapData from "@/data/classic-snapbacks.json";
import beanieData from "@/data/team-beanies.json";
import { ONE_SIZE } from "@/data/catalog";
import type { Product, ProductImage } from "@/data/types";

/** Most of one item a customer can buy in a single order. */
export const MAX_PER_ORDER = 6;
const COLOR = "team";
const ART = { crown: "#0b1f3a", visor: "#0b1f3a", under: "#142b4d", button: "#0b1f3a", mark: "#ffffff" };

// ProductMedia view order: front, side, back, detail (inside).
const photos = (dir: string, name: string): ProductImage[] =>
  (["front", "side", "back", "inside"] as const).map((v) => ({ src: `${dir}/${v}.webp`, alt: `${name}, ${v === "inside" ? "inside" : v} view`, width: 1000, height: 1000 }));

type Raw = { slug: string; team: string; league: string; name?: string; soldOut?: boolean; description?: string; pom?: boolean };

function make(r: Raw, o: { id: string; name: string; type: "snapback" | "beanie"; price: number | null; href: string; dir: string; description: string }): Product {
  return {
    id: o.id,
    slug: r.slug,
    name: o.name,
    type: o.type,
    style: o.type === "beanie" ? (r.pom ? "pom-beanie" : "cuff-beanie") : "snapback",
    brand: "HatWear",
    league: (["MLB", "NFL", "NBA"].includes(r.league) ? r.league : undefined) as Product["league"],
    team: r.team,
    mark: "",
    price: o.price ?? 0,
    ...(o.price == null ? { priceOnRequest: true } : {}),
    colorways: [{ id: COLOR, name: "Team colours", family: "Navy", swatch: ART.crown, art: ART }],
    sizes: [ONE_SIZE],
    stock: { [COLOR]: { [ONE_SIZE]: r.soldOut ? 0 : MAX_PER_ORDER } },
    description: o.description,
    details: [],
    care: [],
    isNew: false,
    arrival: 0,
    images: { [COLOR]: photos(o.dir, o.name) },
    source: "owner",
    href: o.href,
  };
}

const snapPrice = snapData.price as number | null;
const beaniePrice = beanieData.price as number | null;

export const OWNER_PRODUCTS: Product[] = [
  ...(snapPrice
    ? (snapData.hats as Raw[]).map((h) =>
        make(h, {
          id: `snap-${h.league.toLowerCase()}-${h.slug}`,
          name: `${h.team} Classic Snapback`,
          type: "snapback",
          price: snapPrice,
          href: `/snapbacks/${h.slug}`,
          dir: `/assets/hats/${h.league.toLowerCase()}/${h.slug}`,
          description: `A classic ${h.team} snapback with a flat brim and an adjustable snap closure.`,
        }),
      )
    : []),
  ...(true
    ? (beanieData.beanies as Raw[]).map((b) =>
        make(b, {
          id: `beanie-${b.slug}`,
          name: b.name ?? `${b.team} Beanie`,
          type: "beanie",
          price: beaniePrice,
          href: `/beanies/${b.slug}`,
          dir: `/assets/beanies/${b.slug}`,
          description: b.description ?? "",
        }),
      )
    : []),
];

const BY_ID = new Map(OWNER_PRODUCTS.map((p) => [p.id, p]));
export const getOwnerProduct = (id: string) => BY_ID.get(id);
export const snapbackProductId = (league: string, slug: string) => `snap-${league.toLowerCase()}-${slug}`;
export const beanieProductId = (slug: string) => `beanie-${slug}`;
export const productHref = (p: Pick<Product, "slug" | "href">, colorId?: string) => p.href ?? `/product/${p.slug}${colorId ? `?color=${colorId}` : ""}`;

/** Short codes shown next to team names in menus. */
export const OWNER_TEAM_CODES: Record<string, string> = {
 "Arizona Diamondbacks": "ARI",
 "Athletics (Oakland A’s)": "ATH",
 "Atlanta Braves": "ATL",
 "Baltimore Orioles": "BAL",
 "Boston Red Sox": "BOS",
 "Chicago Cubs": "CHC",
 "Chicago White Sox": "CWS",
 "Cincinnati Reds": "CIN",
 "Cleveland Guardians": "CLE",
 "Colorado Rockies": "COL",
 "Detroit Tigers": "DET",
 "Houston Astros": "HOU",
 "Kansas City Royals": "KC",
 "Los Angeles Angels": "LAA",
 "Los Angeles Dodgers": "LAD",
 "Miami Marlins": "MIA",
 "Milwaukee Brewers": "MIL",
 "Minnesota Twins": "MIN",
 "New York Mets": "NYM",
 "New York Yankees": "NYY",
 "Philadelphia Phillies": "PHI",
 "Pittsburgh Pirates": "PIT",
 "San Diego Padres": "SD",
 "San Francisco Giants": "SF",
 "Seattle Mariners": "SEA",
 "St. Louis Cardinals": "STL",
 "Texas Rangers": "TEX",
 "Toronto Blue Jays": "TOR",
 "Washington Nationals": "WSH",
 "Arizona Cardinals": "ARI",
 "Atlanta Falcons": "ATL",
 "Baltimore Ravens": "BAL",
 "Buffalo Bills": "BUF",
 "Carolina Panthers": "CAR",
 "Chicago Bears": "CHI",
 "Cincinnati Bengals": "CIN",
 "Cleveland Browns": "CLE",
 "Dallas Cowboys": "DAL",
 "Detroit Lions": "DET",
 "Green Bay Packers": "GB",
 "Houston Texans": "HOU",
 "Indianapolis Colts": "IND",
 "Kansas City Chiefs": "KC",
 "Las Vegas Raiders": "LV",
 "Los Angeles Chargers": "LAC",
 "Los Angeles Rams": "LAR",
 "Miami Dolphins": "MIA",
 "Minnesota Vikings": "MIN",
 "New England Patriots": "NE",
 "New Orleans Saints": "NO",
 "New York Giants": "NYG",
 "New York Jets": "NYJ",
 "Philadelphia Eagles": "PHI",
 "Pittsburgh Steelers": "PIT",
 "San Francisco 49ers": "SF",
 "Seattle Seahawks": "SEA",
 "Tampa Bay Buccaneers": "TB",
 "Tennessee Titans": "TEN",
 "Washington Commanders": "WAS",
 "Chicago Bulls": "CHI",
 "Golden State Warriors": "GSW",
 "Los Angeles Lakers": "LAL",
 "Sacramento Kings": "SAC",
 "Brooklyn Nets": "BKN",
 "Los Angeles Clippers": "LAC"
};
