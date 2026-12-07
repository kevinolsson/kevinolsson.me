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
  sub: "A Stockholm-based design engineer with 10+ years across UX and development who specializes in Design Systems and well thought out interfaces.",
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
  // the pink button at the right end of the nav, and the file name it saves the PDF as
  cvButton: "Download CV",
  cvFileName: "Kevin-Olsson-CV.pdf",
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
      "Led the bank's design system and front-end standards, with a focus on accessibility and growing people.",
    bullets: [],
    story: [
      "Accessibility was the name of the game at Handelsbanken. Our big goal was to make the bank's whole web app WCAG-compliant under the European Accessibility Act. We did it through the design system. We built accessible components and defined clear patterns, so developers got accessibility right by default instead of fixing it one page at a time.",
      'When I joined, the Handelsbanken Design System (HDS) was just a folder of components inside the core package, labeled "reusable". Over my four years there, we turned it into a mature, documented package used by 20+ teams across the bank. Before I left, I helped build the token library and theming system that now powers Handelsbanken\'s new rebrand. I was also exploring a move from React to web components, so HDS could work across any framework.',
      "As Tech Lead, I had the final say on how CSS was written across the bank. I set strict standards for 200+ developers. The tricky part was balance. We wanted to use modern CSS, but we also had to support older browsers. I used Baseline to decide which features were safe to use and when.",
      "The part I'm proudest of is the people. I led a cross-functional team of 15 talented designers and developers. I also mentored junior developers, and many of them have since become strong senior developers in their own right."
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
    bullets: [],
    story: [
      "Påmind is where I really learned the craft. I built the company's first component library, which later grew into a proper design system. From there, I worked across Påmind's apps, bringing in those shared components so everything felt like one product.",
      "I also took ownership of the Supplier Platform, the portal suppliers used to work with Påmind. It was full of giant, multi-page forms. My focus was making them easy to get through, so suppliers never felt overwhelmed.",
      "On the technical side, this is where I mastered Redux Saga and managing global state. I also moved our code from class components to function components with hooks."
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
    bullets: [],
    story: [
      "I started at ComeOn as a team of one, taking over messy consultant work. Over time, I built that into a strong team that turned out quality work, and it later became ComeOn's online campaign team. Together, we kept 20 white-label brands aligned and built high-converting marketing pages for each one. We worked closely with designers on campaigns for big moments like Christmas, New Year's and the 2018 World Cup.",
      "Behind the scenes, I loved prototyping new ideas. One of them changed how ComeOn's site was laid out. Back then, ComeOn had separate mobile and desktop layouts, loaded based on the device. I prototyped a single responsive layout using CSS Grid, which was still new at the time. It looked complex but was simple to maintain, ran fast, and made laying out ComeOn's games much easier."
    ]
  },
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
      "Co-founder and lead designer of a design and development studio in Manila.",
    bullets: [],
    story: [
      "I started Kirigami with my best friend. Our goal was to bring world-class design and product work to the Filipino community. I ran the whole design process, from research and wireframes to prototypes and final designs. I also built parts of the front end, and worked closely with clients in the Philippines and abroad to shape what we built.",
      "We built many of our client sites on Wagtail, the Django-based CMS. That caught the eye of Torchbox, the company behind Wagtail, and they went on to acquire Kirigami."
    ]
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
    summary: "Design and development intern.",
    bullets: [],
    story: [
      "This internship was my start in the industry. I designed and built websites in Magento and WordPress, and helped the team with day-to-day tasks."
    ]
  }
];

// Skills and interests, as the old site had them (outlined tags; a heart marks a favorite).
export interface Skill {
  label: string;
  favorite?: boolean;
}

export const skills: {
  heading: string;
  groups: { name: string; note?: string; items: Skill[] }[];
} = {
  heading: "Skills and Interests",
  groups: [
    {
      name: "AI",
      items: [
        { label: "Claude" },
        { label: "Claude Code" },
        { label: "AI Agents" },
        { label: "Agentic Design & Development Workflows" },
        { label: "AI-assisted Figma" }
      ]
    },
    {
      name: "Technical",
      items: [
        { label: "TypeScript", favorite: true },
        { label: "React", favorite: true },
        { label: "Next.js" },
        { label: "CSS", favorite: true },
        { label: "CSS Variables", favorite: true },
        { label: "Tailwind CSS" },
        { label: "shadcn/ui" },
        { label: "Mantine UI" },
        { label: "Node.js" },
        { label: "PostgreSQL" },
        { label: "AWS" },
        { label: "Azure" },
        { label: "Coolify" },
        { label: "Storybook.js", favorite: true },
        { label: "React Testing Library" },
        { label: "Git" },
        { label: "Redux" },
        { label: "JavaScript (ES6)" },
        { label: "Webpack" },
        { label: "MaterialUI" },
        { label: "HTML" },
        { label: "Jest" },
        { label: "Enzyme" },
        { label: "i18n" },
        { label: "Sass", favorite: true },
        { label: "JSS" },
        { label: "Design Systems" },
        { label: "Netlify CMS" },
        { label: "SQL" },
        { label: "Agile Methodology" },
        { label: "JIRA" },
        { label: "PHP" },
        { label: "WordPress" },
        { label: "Advanced Custom Fields" }
      ]
    },
    {
      name: "Design",
      items: [
        { label: "Product Design" },
        { label: "User Experience (UX)", favorite: true },
        { label: "Motion Design" },
        { label: "GSAP" },
        { label: "Motion" },
        { label: "React Spring" },
        { label: "Lottie" },
        { label: "Brand" },
        { label: "Prototyping" },
        { label: "Design Tokens" },
        { label: "Accessibility (WCAG)" },
        { label: "Figma", favorite: true },
        { label: "User Interface (UI)" },
        { label: "Sketch", favorite: true },
        { label: "Design Systems" },
        { label: "Abstract" },
        { label: "Proto.io" },
        { label: "Marvel" },
        { label: "inVision" },
        { label: "Zeplin" },
        { label: "UX Research" },
        { label: "Typography", favorite: true }
      ]
    },
    {
      name: "Language",
      note: "(Spoken natively)",
      items: [{ label: "English" }, { label: "Swedish" }, { label: "Tagalog" }]
    },
    {
      name: "Interests",
      items: [
        { label: "Programming" },
        { label: "Designing" },
        { label: "Building things" },
        { label: "Eating", favorite: true },
        { label: "Cooking" },
        { label: "Baking" },
        { label: "Travelling" },
        { label: "Meeting new people", favorite: true },
        { label: "Playing video games" },
        { label: "F1 Motosport" },
        { label: "Esports" },
        { label: "Climbing" }
      ]
    }
  ]
};

// Education, as the old site had it: the school's seal, the degree and the thesis award.
export const education = {
  heading: "Education",
  entries: [
    {
      school: "De La Salle University",
      logo: "/images/dlsu.jpg",
      place: "Manila, Philippines",
      degree: "BS Computer Science. Majored in Network Engineering 2015",
      award: {
        label: "Awards:",
        text: "Most outstanding thesis:",
        link: {
          text: "A Tor-based distributed VPN network system (Potator)",
          href: "https://github.com/mixxorz/potator"
        }
      }
    }
  ]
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
  // a link out (Behance, or the project's own website); projects without one open their own page
  external?: string;
  // read out after the name when it links out (default: on Behance, opens in a new tab)
  externalLabel?: string;
  story?: ProjectStory;
  // left off the site for now (its grid card and its page); see TODO.md
  hidden?: boolean;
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

// The two projects meant to get their own page here (TODO.md). Until Kevin has written CLVR
// Benefits' page, its card links out to its website; Draft Dota stays hidden.
// CLVR Benefits' own page, kept for when it's written (TODO.md)
export const clvrStory: ProjectStory = {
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
};

const featured: Project[] = [
  {
    slug: "clvr-benefits",
    name: "CLVR Benefits",
    caption: CAPTIONS["CLVR Benefits"],
    thumbnail: clvr?.thumbnail,
    external: "https://clvrbenefits.com",
    externalLabel: "opens clvrbenefits.com in a new tab"
    // its own page, once written: story: clvrStory
  },
  {
    slug: "draft-dota",
    hidden: true,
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

export const projects: Project[] = [...featured, ...behance].filter(
  p => !p.hidden
);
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

// his LinkedIn profile: the nav's icon and the Contact page
export const linkedIn = settings.socialMedia.linkedIn;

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
      href: "mailto:hi@kevinolsson.com"
    },
    ". You can also reach out to me on ",
    { text: "LinkedIn", href: settings.socialMedia.linkedIn },
    "."
  ] as Inline[],
  note: [
    "I am currently employed full time at ",
    { text: "Ubiquiti", href: "https://ui.com/" },
    " as a Design Systems Engineer. However, don’t let that stop you from reaching out!"
  ] as Inline[]
};
