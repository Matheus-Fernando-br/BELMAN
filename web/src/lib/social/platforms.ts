// Plataformas da aba Redes Sociais. Para incluir uma nova (TikTok, YouTube…), adicione um item
// aqui e crie a pasta da rota; a tela de escolha se monta sozinha a partir desta lista.

export type PlatformKey = "whatsapp" | "instagram" | "tiktok" | "youtube";

export type Platform = {
  key: PlatformKey;
  name: string;
  description: string;
  href: string;
  /** "disponivel" aparece como card ativo; "em_breve" só aparece se showUpcoming for true. */
  availability: "disponivel" | "em_breve";
  /** Caminho SVG (viewBox 0 0 24 24), desenhado em traço. */
  icon: string;
};

export const PLATFORMS: Platform[] = [
  {
    key: "whatsapp",
    name: "WhatsApp",
    description: "Gerencie contatos, crie campanhas e envie mensagens personalizadas.",
    href: "/studio/social/whatsapp",
    availability: "disponivel",
    icon: "M12 3.5a8.5 8.5 0 0 0-7.4 12.7L3.5 20.5l4.4-1.1A8.5 8.5 0 1 0 12 3.5zM9 8.2c.3-.6.6-.6.9-.6h.6c.2 0 .4.1.5.4l.8 1.8c.1.3 0 .5-.1.7l-.6.7c-.1.2-.2.4 0 .6.4.8 1.6 2.1 2.9 2.6.2.1.4 0 .6-.1l.7-.8c.2-.2.4-.3.7-.2l1.8.8c.3.1.4.3.4.5 0 .9-.7 2-1.8 2.1-2.8.3-6.6-3-7.2-5.9-.2-1 .1-1.9.8-2.6z",
  },
  {
    key: "instagram",
    name: "Instagram",
    description: "Gerencie sua presença e funcionalidades do Instagram.",
    href: "/studio/social/instagram",
    availability: "disponivel",
    icon: "M7.5 3.5h9a4 4 0 0 1 4 4v9a4 4 0 0 1-4 4h-9a4 4 0 0 1-4-4v-9a4 4 0 0 1 4-4zM12 8.3a3.7 3.7 0 1 0 0 7.4 3.7 3.7 0 0 0 0-7.4zM17.2 6.8h.01",
  },
  {
    key: "tiktok",
    name: "TikTok",
    description: "Publicação e métricas de vídeos curtos.",
    href: "/studio/social/tiktok",
    availability: "em_breve",
    icon: "M14 3.5v11a3.5 3.5 0 1 1-3.5-3.5M14 3.5c.4 2.4 2.1 4 4.5 4.3",
  },
  {
    key: "youtube",
    name: "YouTube",
    description: "Vídeos, Shorts e métricas do canal.",
    href: "/studio/social/youtube",
    availability: "em_breve",
    icon: "M3.5 8.5c0-1.7 1.2-3 2.9-3.1C8.2 5.2 10 5.1 12 5.1s3.8.1 5.6.3c1.7.1 2.9 1.4 2.9 3.1v7c0 1.7-1.2 3-2.9 3.1-1.8.2-3.6.3-5.6.3s-3.8-.1-5.6-.3c-1.7-.1-2.9-1.4-2.9-3.1zM10.3 9.3v5.4l4.6-2.7z",
  },
];

/** Plataformas mostradas na tela de escolha. */
export const visiblePlatforms = (showUpcoming = false) => PLATFORMS.filter((p) => p.availability === "disponivel" || showUpcoming);
