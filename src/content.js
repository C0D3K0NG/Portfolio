// Everything personal lives here. Edit this file; the animation code never needs to change.
export const content = {
  name: 'RAJDEEP',
  // The browser tab, search results and the preview when the link is shared (picture: public/share.jpg)
  share: {
    title: 'Rajdeep Saha',
    tab: 'Rajdeep Saha | Cybersecurity and computer science student', // the browser tab and the headline in search results
    text: 'Computer science student looking for opportunities in cybersecurity. Swing through the city to see my work.',
    picture: 'A hooded hero in black and gold dives past lit windows at night, above the name RAJDEEP',
  },
  // Only search engines read this. It says which Rajdeep Saha this is, so keep it true and specific.
  search: {
    text: 'Rajdeep Saha is a computer science student at Academy of Technology College, from Krishnagar, West Bengal, looking for opportunities in cybersecurity. Projects, skills and résumé.',
    alias: 'C0D3K0NG',
    town: 'Krishnagar', region: 'West Bengal', country: 'IN',
    college: 'Academy of Technology College',
    google: '', // the code from Google Search Console, "HTML tag" method: only the part inside content="..."
  },
  role: '',
  loadingText: ['with great power', 'comes great responsibility'],
  // What is on the monitor in the opening shot. {name} becomes the name above.
  // Up to 10 lines of about 38 characters; the output appears after he has gone.
  screen: {
    file: 'secret-identity.js',
    code: [
      "import { power } from './great';",
      '',
      "const hero = '{name}';",
      'const sleep = null; // overrated',
      '',
      'while (city.needs(hero)) {',
      '  coffee.refill();',
      "  thread.twist('red', 'blue');",
      '  if (storm) await hero.leap();',
      '}',
    ],
    output: ['$ node secret-identity.js', '✓ mask on   ✓ window open', '! responsibility: still great'],
    status: ['main*', '0 errors, 1 secret', '3:07 AM'],
  },
  // The neon signs he swings past before Origin. big can be one line or two; keep them to a word or so each.
  signs: [
    { small: 'KRISHNAGAR', big: ['HELLO', 'CITY'], note: 'West Bengal' },
    { small: 'STUDYING', big: ['COMPUTER', 'SCIENCE'], note: '2023 to now' },
    { small: 'CAMPUS AMBASSADOR', big: ['GEEKS', 'FOR GEEKS'], note: 'Dec 2024 to Jan 2025' },
    { small: 'NOW SHOWING', big: 'SYNCBOARD', note: 'one board, many hands' },
    { small: 'NOW SHOWING', big: ['NETWORK', 'LAB'], note: 'finds weak spots first' },
    { small: 'LOOKING FOR', big: ['CYBER', 'SECURITY'], note: 'opportunities' },
  ],
  // Hung on the web. Each group lights up in turn; names appear exactly as typed here.
  skills: {
    title: 'Skills',
    hint: 'Touch a skill to pluck its thread.',
    groups: [
      { name: 'Languages', items: ['Python', 'C', 'C++', 'Bash', 'SQL'] },
      { name: 'Interfaces', items: ['HTML', 'CSS', 'UI/UX design', 'Figma'] },
      { name: 'Data', items: ['PostgreSQL', 'Supabase', 'Firebase'] },
      { name: 'Systems', items: ['Linux', 'Docker', 'Git'] },
      { name: 'Network and security', items: ['Burp Suite', 'Wireshark', 'Postman'] },
      { name: 'AI and editor', items: ['Claude Code', 'ChatGPT', 'AI tools', 'VS Code'] },
    ],
  },
  // A file in /public, made from this page by `npm run resume`: run that again after changing anything here. Empty for none
  resume: 'rajdeep-saha-resume.pdf',
  origin: {
    label: 'Chapter I',
    title: 'Origin',
    story: [
      "I'm Rajdeep Saha, a computer science student from Krishnagar, West Bengal.",
      'I like knowing how systems and networks work, and how they can be broken. So I spend my time in Linux, scanning for weak spots and building software that holds up.',
      "I'm looking for opportunities in cybersecurity.",
    ],
    // art: 'stage', 'chip', 'books' or 'kite' draws a small picture beside the step; leave it out for none
    path: [
      { art: 'stage', when: 'Dec 2024 to Jan 2025', what: 'Campus Ambassador, GeeksforGeeks', more: 'I ran workshops, coding challenges and online campaigns, and helped other students learn about cybersecurity.' },
      { art: 'chip', when: '2023 to now', what: 'B.Tech in Computer Science', more: 'Academy of Technology College. Average CGPA 8.0.' },
      { art: 'books', when: '2020 to 2022', what: 'Senior Secondary, 83%', more: 'Krishnagar Public School.' },
      { art: 'kite', when: '2009 to 2020', what: 'Secondary, 89%', more: 'Bishop Morrow School.' },
    ],
  },
  // demo: 'lab' or 'board' picks the working demo; leave it out for a project without one.
  // link is optional: { text, url }.
  projects: {
    title: 'Projects',
    items: [
      {
        name: 'Network Vulnerability Assessment Lab', demo: 'lab',
        text: 'A lab for finding weak spots before someone else does.',
        points: [
          'Scanned local and virtual networks with open-source tools',
          'Found Linux misconfigurations and other common weaknesses',
          'Wrote up each finding with a way to fix it',
        ],
        tools: ['Linux', 'Vulnerability scanning', 'Reporting'],
      },
      {
        name: 'SyncBoard', demo: 'board',
        text: 'A board that several people can work on at the same moment.',
        points: [
          'Changes reach everyone live over WebSockets',
          'Secure sessions, with control over who can do what',
          'Deployed and tested on Linux with Docker',
        ],
        tools: ['WebSockets', 'Docker', 'Access control'],
      },
    ],
  },
  // The one-page summary for people in a hurry. Its facts come from the sections above and below.
  quick: { button: 'Quick view', open: 'In a hurry? See the quick view', path: 'Experience and education', resume: 'Download résumé', close: 'Close' },
  // The page for a wrong address
  lost: { title: 'Wrong rooftop', text: 'There is no page at this address. It may have moved, or the link is broken.', home: 'Swing back home', picture: 'The hooded hero swinging through the city at night, past a red neon sign that reads 404, wrong rooftop' },
  // Things to find. The hint shows in the terminal until it is found.
  secrets: {
    hello: 'You found the terminal. Type help, or just ask a question.',
    all: 'That is all of them. The Aurora suit is yours: open Customise to wear it.',
    list: {
      terminal: { name: 'The terminal', hint: 'A prompt is waiting near the end of the page.', found: 'You found the terminal.' },
      cat: { name: 'The night cat', hint: 'Someone else is awake on a ledge, watching the title.', found: 'You found the night cat.' },
      balloon: { name: 'The lost balloon', hint: 'A child let go of something red. It drifts where he swings.', found: 'You popped the lost balloon.' },
      name: { name: 'Thunder on call', hint: 'Knock three times on the name.', found: 'You called the thunder.' },
      wink: { name: 'The wink', hint: 'He rides the thread at the top of every page. Say hello.', found: 'He winked at you.' },
      chord: { name: 'The chord', hint: 'Pluck five different skills, quickly.', found: 'You played a chord on the web.' },
      ghost: { name: 'Ghost in the snow', hint: 'Dress him so he disappears in white weather.', found: 'A ghost in the snow. Nobody can see him now.' },
    },
  },
  game: {
    name: 'Endless swing',
    title: 'Your turn',
    text: 'Take the web yourself. Swing down an avenue that never ends, dodge what is in the way and catch stars to spend on new suits, trims and web colours.',
    button: 'Play endless swing',
  },
  contact: {
    title: 'Get in touch',
    menu: 'Contact',
    text: 'Have a role, a project or a question? Send me an email.',
    email: '1rajofficial0@gmail.com',
    links: [
      { text: 'LinkedIn', url: 'https://www.linkedin.com/in/rajdeep-saha-b92452292/' },
      { text: 'GitHub', url: 'https://github.com/C0D3K0NG' },
    ],
  },
};
