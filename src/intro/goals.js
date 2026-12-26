// Small goals for the endless swing. Three are open at a time; a finished one pays its stars and makes room for the next.
// each: [name, what to do, how much, stars]. The number is reached within a single run.
const LIST = [
  ['m300', 'Swing 300 metres', 300, 2, (r) => r.metres],
  ['s6', 'Catch 6 stars', 6, 2, (r) => r.caught],
  ['u1', 'Catch a glowing power', 1, 2, (r) => r.used],
  ['n2', 'Have 2 close calls', 2, 2, (r) => r.near],
  ['c400', 'Swing 400 metres without a knock', 400, 3, (r) => r.clean],
  ['k1', 'Skim the street without touching it', 1, 2, (r) => r.skims],
  ['f1', 'Get past a firewall', 1, 2, (r) => r.past.firewall ?? 0],
  ['m800', 'Swing 800 metres', 800, 3, (r) => r.metres],
  ['d3', 'Get past 3 drones', 3, 3, (r) => r.past.drone ?? 0],
  ['s20', 'Catch 20 stars', 20, 3, (r) => r.caught],
  ['h1', 'Slip past the news helicopter', 1, 3, (r) => r.past.copter ?? 0],
  ['n6', 'Have 6 close calls', 6, 3, (r) => r.near],
  ['c1000', 'Swing 1,000 metres without a knock', 1000, 4, (r) => r.clean],
  ['k4', 'Skim the street 4 times', 4, 4, (r) => r.skims],
  ['u6', 'Catch 6 powers', 6, 4, (r) => r.used],
  ['p3000', 'Score 3,000', 3000, 4, (r) => r.score],
  ['m2000', 'Swing 2,000 metres', 2000, 5, (r) => r.metres],
].map(([id, text, need, pay, count]) => ({ id, text, need, pay, count }));

const KEY = 'swing-goals';
let done = new Set();
const read = () => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (Array.isArray(v)) for (const id of v) if (LIST.some((g) => g.id === id)) done.add(id); } catch { /* damaged or private mode: carry on from memory */ } };
const write = () => { try { localStorage.setItem(KEY, JSON.stringify([...done])); } catch { /* private mode */ } };

export function createGoals() {
  let open = [], fresh = [];
  const fill = () => { read(); open = LIST.filter((g) => !done.has(g.id)).slice(0, 3); };
  fill();
  return {
    begin() { fresh = []; fill(); },
    // What has just been finished. The next goal only opens with the next run, so one run cannot clear the whole list
    check(run) {
      const won = open.filter((g) => !done.has(g.id) && g.count(run) >= g.need);
      if (won.length) { for (const g of won) { done.add(g.id); fresh.push(g); } write(); }
      return won;
    },
    // For the card: the three of this run, with how far each one got
    list(run) { return open.map((g) => ({ text: g.text, pay: g.pay, done: done.has(g.id), at: run && !done.has(g.id) && g.need > 1 ? Math.min(g.need, Math.floor(g.count(run))) : 0, need: g.need })); },
    get left() { return LIST.length - done.size; },
    get total() { return LIST.length; },
  };
}
