/*
 * Everything the new site says, in one place: the resume, the projects and the contact page.
 *
 * The words come from Kevin's writing doc ("Resume and projects: writing",
 * https://claude.ai/artifact/3eQxLxqhXqmzzQ2Ra6FKhV): when the doc changes, this file is
 * updated from it, so all copy lives here and nowhere else. Text in [square brackets] is a gap
 * still to be written; the site shows it as a visible placeholder.
 */
import legacyProjects from "./legacyProjects.json";
import settings from "./settings.json";

// The map's places: a workplace's stop id (see components/StockholmMap/chapters.ts), or the overview.
export type MapPlace =
  "overview" | "ubiquiti" | "handelsbanken" | "pamind" | "comeon";

// Kevin's face, round, at the top of the map column (cropped from images/uploads/profile.jpg)
export const avatar = "/images/uploads/avatar.jpg";

export const intro = {
  heading: "Hi! I'm Kevin Olsson.",
  sub: "A design engineer with 10+ years across UX and development who specializes in Design Systems and well thought out interfaces.",
  // at the bottom of the first screen, fading out as you scroll
  hint: "Scroll down to read about my experiences."
};

export const experience = {
  heading: "Experience",
  // the CV line, with "download my CV" as the link
  cvBefore: "For a more condensed outline of my experience, please",
  cvLink: "download my CV",
  // the PDF the link opens: drop it in public/ under this name
  cvUrl: "/kevin-olsson-cv.pdf",
  earlierHeading: "Earlier"
};

export interface Role {
  // the section's id on the page (#ubiquiti)
  id: string;
  // where the map goes while the role is in view; earlier roles have no building
  place: MapPlace;
  company: string;
  logo: string;
  title: string;
  dates: string;
  // an earlier title at the same place, shown under the first
  before?: string;
  location: string;
  // the brand color (the same as the hero's on the map): the role's pill when it's active
  color?: string;
  // the role's pill on the map: a shorter name, if needed, and the short years
  short?: string;
  span: string;
  summary: string;
  bullets: string[];
  // the role told as short paragraphs instead of bullets (shown in their place when set)
  story?: string[];
}

// Newest first. The four workplaces have a building on the map, so they also get a pill there.
export const roles: Role[] = [
  {
    id: "ubiquiti",
    place: "ubiquiti",
    company: "Ubiquiti",
    logo: "/images/logos/ubiquiti.svg",
    color: "#006FFF",
    title: "Design Systems Engineer",
    dates: "July 2025 – present",
    location: "Stockholm, Sweden",
    span: "2025 – now",
    summary:
      "Building high performance reusable components and protecting consistency between different UniFi applications to ensure a consistent good UX between all our services.",
    bullets: [],
    story: [
      "My day-to-day is spent on Ubiquiti's design system. Our team builds the reusable React components that every UniFi app runs on, from Network and Protect to Talk and Drive. If you've used a UniFi app, you've used something we built.",
      "At Ubiquiti, we take pride in being our own customers. If something feels off, we feel it too. The Toast notification is where I poured a lot of my own frustration. I pushed hard to get it improved, and it lifted the baseline UX across all our apps.",
      "Another component I'm proud of is the Timeline. You'll find it all over UniFi, including many of our newer Time Machine features. It replaced every old version across our apps, and it became our CEO's favorite component of 2026.",
      "We also care a lot about speed. Our customers run some very large networks, so simple things like tables, tabs and dropdowns need to handle hundreds of thousands of entries without slowing down. When our presales team hit a wall on a big deal because our tables couldn't keep up, we rebuilt them over a weekend so they stay smooth with millions of rows. The deal went through, and one of Brazil's largest school systems became a customer.",
      "What makes Ubiquiti different is the pace. We ship new features almost every week, with no meetings. Most of the work happens in Slack. When teams move that fast, apps can slowly drift apart. Our job is to keep every app looking and feeling like one product. We work with designers in the US, Latvia and Taiwan to turn their designs into components teams can trust. We've also built AI tools that check our apps for design drift and link Figma to code. A UI audit that used to take weeks now takes hours."
    ]
  },
  {
    id: "handelsbanken",
    place: "handelsbanken",
    company: "Svenska Handelsbanken",
    short: "Handelsbanken",
    logo: "/images/handelsbanken.jpg",
    color: "#005FA5",
    title: "Tech Lead",
    dates: "June 2023 – July 2025",
    before: "Front-end Developer, August 2021 – June 2023",
    location: "Stockholm, Sweden",
    span: "2021 – 2025",
    summary:
      "Tech Lead for the bank's design system and front-end standards, after two years as a front-end developer.",
    bullets: [
      "Rebuilt a scattered UI library into one documented design system for 20+ teams, owning brand consistency.",
      "Led a cross-functional team of 15 designers and developers, and mentored junior developers.",
      "Defined the CSS architecture and standards for 200+ developers, with the final say on all CSS in the bank.",
      "Led the team that made the bank’s entire web app WCAG-compliant under the European Accessibility Act."
    ]
  },
  {
    id: "pamind",
    place: "pamind",
    company: "Påmind",
    logo: "/images/pamind.jpg",
    color: "#FD968F",
    title: "Front-end Developer",
    dates: "May 2019 – August 2021",
    location: "Stockholm, Sweden",
    span: "2019 – 2021",
    summary:
      "Front-end developer on Påmind's customer web app, from its React rebuild to its design system.",
    bullets: [
      "Rebuilt the customer web app in React.",
      "Set up its design system with designers, using Storybook to speed up building and testing.",
      "[Add one to three more bullets]"
    ]
  },
  {
    id: "comeon",
    place: "comeon",
    company: "ComeOn",
    logo: "/images/logos/comeon.png",
    color: "#39F56A",
    title: "UX Designer & Front-end Developer",
    dates: "March 2017 – May 2019",
    location: "Stockholm, Sweden",
    span: "2017 – 2019",
    summary:
      "UX designer and front-end developer on marketing pages for 20 white-label brands, and on the promotions platform.",
    bullets: [
      "Owned marketing pages for 20 white-label brands, making each campaign feel unique, not templated.",
      "Led the team that rebuilt and ran the promotions platform.",
      "[Add one to three more bullets]"
    ]
  },
  // The earlier roles aren't on the current CV: the header keeps what the old site said.
  {
    id: "kirigami",
    place: "overview",
    company: "Kirigami Design Company",
    logo: "/images/kirigami.jpg",
    title: "Lead Designer & Co-founder",
    dates: "August 2015 – March 2017",
    location: "Manila, Philippines",
    span: "2015 – 2017",
    summary:
      "[Not on your current CV: add the title, years, a line about the role and a few bullets, or drop this role]",
    bullets: []
  },
  {
    id: "pandora",
    place: "overview",
    company: "Pandora Security Labs",
    logo: "/images/pandora.jpg",
    title: "Designer & Developer Intern",
    dates: "March 2014 – June 2014",
    location: "Ortigas, Philippines",
    span: "2014",
    summary: "[Not on your current CV either: add it the same way, or drop it]",
    bullets: []
  }
];

export const skills = {
  heading: "Skills",
  groups: [
    {
      name: "AI",
      items:
        "Claude, Claude Code, AI agents, agentic design and development workflows, AI-assisted Figma"
    },
    {
      name: "Tech",
      items:
        "TypeScript, React, Next.js, CSS, Tailwind CSS, Node.js, PostgreSQL, Storybook, React Testing Library, Git"
    },
    {
      name: "Design",
      items:
        "Product and UX design, motion (GSAP, Motion, React Spring, Lottie), brand, prototyping, design tokens, accessibility (WCAG), Figma"
    }
  ]
};

export const education = {
  heading: "Education",
  entries: [
    {
      school: "De La Salle University",
      rest: ", Manila, Philippines · BS Computer Science, Major in Network Engineering · 2015"
    }
  ]
};

// the two quiet links at the end of the resume
export const nextSteps = {
  projects: "See my projects",
  contact: "Get in touch"
};

export interface ProjectFacts {
  role: string;
  timeframe: string;
  team: string;
  platform: string;
  live?: { label: string; url: string };
}

export interface ProjectStory {
  // one line: what it is
  summary: string;
  hero?: string;
  facts: ProjectFacts;
  // why it existed, and what was hard (a gap until written)
  context: string;
  did: string[];
  decisions: { title: string; body: string }[];
  result: string;
}

export interface Project {
  slug: string;
  name: string;
  // at most one line
  caption: string;
  thumbnail?: string;
  // a Behance link; projects without one open their own page here
  external?: string;
  story?: ProjectStory;
}

// the grid's captions, from the doc
const CAPTIONS: Record<string, string> = {
  "CLVR Benefits": "Employee benefits platform",
  "Draft Dota": "[One line]",
  LiveCard: "A Yelp/Groupon like service",
  "A Collection of Landing Pages": "A collection of landing pages",
  Citihub: "Branding & Web Design",
  Esalin: "Filipino based translation",
  Maxwax: "Waxing & Brow Design Studio",
  Nailaholics: "Nail & Pampering Destination",
  "Prime Cut": "Meat shop",
  Puerto: "Tapas Vino",
  "Ragnarok Online": "Once upon a time: I made these.",
  SC3: "Olympic Lifting Diagnostics and Performance App",
  TORU: "Cases for iPhone and Android Phones"
};

// "Citihub - Branding & Web Design" → "Citihub"
const nameOf = (title: string): string => {
  const at = title.indexOf(" - ");
  return at < 0 ? title : title.slice(0, at);
};

const clvr = legacyProjects.find(p => p.name.endsWith("clvr-benefits"));

// The two projects with their own page here.
const featured: Project[] = [
  {
    slug: "clvr-benefits",
    name: "CLVR Benefits",
    caption: CAPTIONS["CLVR Benefits"],
    thumbnail: clvr?.thumbnail,
    story: {
      summary:
        "An employee benefits platform, designed and built end to end, now used by 1,000+ active users.",
      hero: clvr?.thumbnail,
      facts: {
        role: "Design and full-stack development, end to end",
        timeframe: "[Years]",
        team: "One person, with an agentic AI workflow",
        platform: "Web, iOS and Android",
        live: { label: "clvrbenefits.com", url: "https://clvrbenefits.com" }
      },
      context:
        "[Write the rest when ready: the years, the context, two or three key decisions, and the result]",
      did: [
        "Led design and built all of CLVR’s software end to end, from brand, research and wireframes to full-stack code and CI/CD, now used by 1,000+ active users.",
        "Built a 130+ component library with 700+ design tokens, with Storybook docs and tests that enforce it in code.",
        "Designed and shipped a real-time, multiplayer onboarding flow with live presence for a holding company with 60 subsidiaries, working closely with the customer to turn a painful process into a simple one.",
        "Shipped iOS and Android apps from one React codebase with Capacitor, with native-like transitions.",
        "Run design and code with a fully agentic AI workflow, so a one-person team ships like a full product team."
      ],
      decisions: [],
      result: ""
    }
  },
  {
    slug: "draft-dota",
    name: "Draft Dota",
    caption: CAPTIONS["Draft Dota"],
    story: {
      summary: "[Write this when ready]",
      facts: {
        role: "[Your role]",
        timeframe: "[Years]",
        team: "[Team or solo]",
        platform: "[Platform]"
      },
      context: "",
      did: [],
      decisions: [],
      result: ""
    }
  }
];

// Every other project opens on Behance, newest first.
const behance: Project[] = legacyProjects
  .filter(p => p !== clvr)
  .sort((a, b) => +new Date(b.date) - +new Date(a.date))
  .map(p => {
    const name = nameOf(p.title);
    return {
      slug: p.name,
      name,
      caption: CAPTIONS[name] ?? "",
      thumbnail: p.thumbnail,
      external: p.value
    };
  });

export const projects: Project[] = [...featured, ...behance];
export const projectsCopy = {
  heading: "Projects",
  missingThumbnail: "Thumbnail to come",
  // read out after a Behance project's name
  external: "on Behance, opens in a new tab",
  back: "Back to Projects",
  next: "Next project",
  facts: {
    role: "Role",
    timeframe: "Timeframe",
    team: "Team",
    platform: "Platform",
    live: "Live"
  },
  sections: {
    context: "Context",
    did: "What I did",
    decisions: "Key decisions",
    result: "Result"
  }
};

export const projectBySlug = (slug?: string): Project | undefined =>
  projects.find(p => p.slug === slug && p.story);

// Contact: the original site's page, word for word. Each line is plain text and links.
export type Inline = string | { text: string; href: string; bold?: boolean };
export const contact = {
  title: "Contact",
  heading: [
    "Say ",
    { text: "hej, kamusta!", href: "mailto:hi@kevinolsson.com" }
  ] as Inline[],
  lead: [
    "You can get in touch with me at ",
    {
      text: "hi@kevinolsson.com",
      href: "mailto:hi@kevinolsson.com",
      bold: true
    },
    ". You can also reach out to me on ",
    { text: "LinkedIn", href: settings.socialMedia.linkedIn, bold: true },
    "."
  ] as Inline[],
  note: [
    "I am currently employed full time at ",
    { text: "Ubiquiti", href: "https://ui.com/" },
    " as a Design Systems Engineer. However, don’t let that stop you from reaching out! I love building things so I am always open for a chat!"
  ] as Inline[]
};
