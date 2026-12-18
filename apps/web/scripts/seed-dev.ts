/**
 * Seed de DESENVOLVIMENTO (idempotente).
 *
 * Cadastra apenas os dois sentidos da Ponte Internacional da Amizade como
 * acessos PENDENTES DE VALIDAÇÃO. As coordenadas são APROXIMADAS e precisam ser
 * conferidas em campo antes de marcar o acesso como "validated" no painel.
 *
 * Registra também as câmeras públicas encontradas na pesquisa como fontes PENDENTES
 * DE AUTORIZAÇÃO: desabilitadas e sem endereço de stream. Nenhuma pode ser capturada
 * até que o dono autorize por escrito e um admin registre a autorização no painel.
 *
 * Não cadastra restrições, filas ou trânsito: nada de dados fictícios.
 *
 * Uso: pnpm db:seed:dev [--with-admin]   (admin via ADMIN_EMAIL / ADMIN_PASSWORD)
 */
import { parseArgs } from "node:util";
import pg from "pg";
import { hashPassword } from "../src/server/auth";

const { values } = parseArgs({ options: { "with-admin": { type: "boolean", default: false } } });

const APPROX_NOTE =
  "COORDENADAS APROXIMADAS, NÃO VERIFICADAS. Validar em campo (ponto de entrada, sentido de chegada e " +
  "cabeceira) antes de mudar o status para 'validated'.";

// Cabeceiras aproximadas da ponte (não verificadas).
const PY_HEAD: [number, number] = [-54.6045, -25.5093];
const BR_HEAD: [number, number] = [-54.5945, -25.511];

const accesses = [
  {
    slug: "ponte-amizade-sentido-brasil",
    name: "Ponte da Amizade — sentido Brasil (acesso principal)",
    description: "Entrada pela cabeceira paraguaia (Ciudad del Este) em direção a Foz do Iguaçu.",
    direction: "to_brazil",
    entry: PY_HEAD,
    bridge: BR_HEAD,
  },
  {
    slug: "ponte-amizade-sentido-paraguai",
    name: "Ponte da Amizade — sentido Paraguai (acesso principal)",
    description: "Entrada pela cabeceira brasileira (Foz do Iguaçu) em direção a Ciudad del Este.",
    direction: "to_paraguay",
    entry: BR_HEAD,
    bridge: PY_HEAD,
  },
];


const PORTAL_TERMS = {
  owner: "Portal da Cidade Foz",
  termsUrl: "https://foz.portaldacidade.com/termos-de-uso",
  termsSummary: "Termos de Uso proíbem scraping, reprodução e uso comercial sem consentimento escrito.",
  notes: "Não capturar frames sem autorização por escrito.",
};

/** Fontes encontradas na pesquisa de 18/12/2026. Só páginas públicas; nenhum endereço de stream. */
const cameras: {
  slug: string;
  name: string;
  owner: string;
  side: "BR" | "PY";
  view: string;
  kind: "fixed" | "ptz" | "rotating" | "unknown";
  streamType: "hls" | "unknown";
  page: string;
  termsUrl: string | null;
  termsSummary: string;
  notes: string | null;
  accessSlug: string | null;
}[] = [
  {
    slug: "portal-cidade-amizade-sentido-paraguai",
    name: "Portal da Cidade Foz — Ponte da Amizade, sentido Paraguai",
    ...PORTAL_TERMS,
    side: "BR",
    view: "Tabuleiro da ponte visto do lado brasileiro, fila saindo do Brasil",
    kind: "unknown",
    streamType: "hls",
    page: "https://foz.portaldacidade.com/cameras-ao-vivo/ponte-da-amizade-sentido-paraguai",
    accessSlug: "ponte-amizade-sentido-paraguai",
  },
  {
    slug: "portal-cidade-amizade-sentido-brasil",
    name: "Portal da Cidade Foz — Ponte da Amizade, sentido Brasil",
    ...PORTAL_TERMS,
    side: "BR",
    view: "Vista PTZ da fila indo para o Brasil (lado paraguaio)",
    kind: "ptz",
    streamType: "hls",
    page: "https://foz.portaldacidade.com/cameras-ao-vivo/ponte-da-amizade-sentido-brasil",
    accessSlug: "ponte-amizade-sentido-brasil",
  },
  {
    slug: "portal-cidade-br277-aduana",
    name: "Portal da Cidade Foz — BR-277, Aduana da Ponte da Amizade",
    ...PORTAL_TERMS,
    side: "BR",
    view: "Área da Receita Federal na aduana brasileira",
    kind: "unknown",
    streamType: "hls",
    page: "https://foz.portaldacidade.com/cameras-ao-vivo/br-277-aduana-ponte-da-amizade",
    accessSlug: null,
  },
  {
    slug: "portal-cidade-br277-sentido-ponte",
    name: "Portal da Cidade Foz — BR-277, sentido Ponte da Amizade",
    ...PORTAL_TERMS,
    side: "BR",
    view: "BR-277 chegando à ponte (viaduto)",
    kind: "unknown",
    streamType: "hls",
    page: "https://foz.portaldacidade.com/cameras-ao-vivo/br-277-sentido-ponte-da-amizade",
    accessSlug: null,
  },
  {
    slug: "genz-aduana",
    name: "GenZ / Montreal Inversiones — Aduana",
    owner: "GenZ / Montreal Inversiones",
    side: "PY",
    view: "Entrada da aduana paraguaia e tráfego lado PY",
    kind: "rotating",
    streamType: "hls",
    page: "https://www.genz.com.py/pagina/camera-puente-de-la-amistad",
    termsUrl: null,
    termsSummary: "Página indica todos os direitos reservados; nada sobre reuso.",
    notes: null,
    accessSlug: null,
  },
  {
    slug: "atacado-connect",
    name: "Atacado Connect — Ponte da Amizade",
    owner: "Atacado Connect",
    side: "PY",
    view: "Câmera rotativa: meio da ponte e entrada da aduana PY",
    kind: "rotating",
    streamType: "hls",
    page: "https://atacadoconnect.com/camera-da-ponte-da-amizade-ao-vivo",
    termsUrl: null,
    termsSummary: "Sem termos específicos publicados.",
    notes: null,
    accessSlug: null,
  },
  {
    slug: "mega-eletronicos-ponte",
    name: "Mega Eletrônicos — Ponte da Amizade",
    owner: "Mega Eletrônicos",
    side: "PY",
    view: "Entrada da aduana PY e ponte, sentido Brasil",
    kind: "unknown",
    streamType: "unknown",
    page: "https://megaeletronicos.com/en-vivo",
    termsUrl: null,
    termsSummary: "Página indica todos os direitos reservados.",
    notes: null,
    accessSlug: null,
  },
];

const client = new pg.Client({
  connectionString: process.env.DATABASE_URL ?? "postgres://fronteira:fronteira@localhost:5432/fronteira",
});
await client.connect();
try {
  for (const a of accesses) {
    const res = await client.query(
      `INSERT INTO access_points (slug, name, description, direction, entry_point, bridge_point, status, notes)
       VALUES ($1,$2,$3,$4,ST_SetSRID(ST_MakePoint($5,$6),4326),ST_SetSRID(ST_MakePoint($7,$8),4326),
               'pending_validation',$9)
       ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [a.slug, a.name, a.description, a.direction, a.entry[0], a.entry[1], a.bridge[0], a.bridge[1], APPROX_NOTE],
    );
    console.log(res.rowCount ? `acesso criado (pendente): ${a.slug}` : `acesso já existe, mantido: ${a.slug}`);
  }

  for (const c of cameras) {
    const res = await client.query(
      `INSERT INTO cameras (slug, name, owner, side, view_description, camera_kind, stream_type, source_page_url,
         terms_url, terms_summary, authorization_status, authorization_notes, enabled, stream_url, access_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending_authorization',$11,false,NULL,
         (SELECT id FROM access_points WHERE slug = $12))
       ON CONFLICT (slug) DO NOTHING RETURNING id`,
      [c.slug, c.name, c.owner, c.side, c.view, c.kind, c.streamType, c.page, c.termsUrl, c.termsSummary, c.notes, c.accessSlug],
    );
    console.log(res.rowCount ? `câmera registrada (pendente de autorização): ${c.slug}` : `câmera já existe, mantida: ${c.slug}`);
  }

  if (values["with-admin"]) {
    const email = process.env.ADMIN_EMAIL;
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password || password.length < 12) {
      throw new Error("--with-admin exige ADMIN_EMAIL e ADMIN_PASSWORD (mín. 12 caracteres)");
    }
    await client.query(
      `INSERT INTO admin_users (email, password_hash, role) VALUES ($1,$2,'admin')
       ON CONFLICT (email) DO NOTHING`,
      [email.toLowerCase(), await hashPassword(password)],
    );
    console.log(`admin pronto: ${email}`);
  }

  console.log(
    "\nLembrete: o acesso lateral pela região do Shopping China NÃO foi cadastrado. " +
      "Cadastre-o no painel (/admin) somente após validação em campo do trajeto e dos sentidos de circulação.",
  );
} finally {
  await client.end();
}
