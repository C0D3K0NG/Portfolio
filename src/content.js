// Everything personal lives here. Edit this file; the animation code never needs to change.
export const content = {
  name: 'RAJDEEP',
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
  resumeUrl: '', // e.g. '/resume.pdf' (put the file in /public). Empty hides the button.
  nextChapter: {
    label: 'Chapter I',
    title: 'Origin',
    text: 'The next chapter starts here. Your story, projects and links will follow the thread.',
  },
};
