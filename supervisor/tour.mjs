const FEATURES = [
  { id: 'routines', title: 'Rotinas', icon: 'bolt', text: 'Me peça para fazer algo todo dia ou para lembrar você numa data.' },
  { id: 'goals', title: 'Metas', icon: 'calendar', text: 'Posso guardar uma meta e acompanhar o próximo passo com você.' },
  { id: 'memory', title: 'Memória', icon: 'memory', text: 'Posso lembrar suas preferências. Você pode revisar o que eu guardei.' },
  { id: 'rooms', title: 'Salas', icon: 'users', text: 'Junte vários bots numa sala quando quiser resolver algo em equipe.' },
  { id: 'pc', title: 'Computador', icon: 'laptop', text: 'Você pode ligar o MyBots ao computador e usar seus bots nos dois aparelhos.' }
];

const useQueries = {
  routines: ["SELECT 1 FROM routines LIMIT 1", "SELECT 1 FROM activity WHERE kind='routine_deleted' LIMIT 1"],
  goals: ["SELECT 1 FROM metadata WHERE key GLOB 'goal.*' LIMIT 1", "SELECT 1 FROM changes WHERE tbl='metadata' AND key GLOB 'goal.*' LIMIT 1"],
  memory: [`SELECT 1 FROM metadata WHERE (key GLOB 'person.memory.line.*' AND json_extract(value,'$.source.label')='Você')
    OR key IN ('person.memory.paused','person.memory.sensitive','person.memory.epoch') OR key GLOB 'chat.memoryless.*' LIMIT 1`],
  rooms: ["SELECT 1 FROM rooms LIMIT 1"],
  pc: ["SELECT 1 FROM metadata WHERE key='sync.peer' AND json_extract(value,'$.known')=1 LIMIT 1"]
};

export class Tour {
  constructor(db, initiative, { computer = false, paired = () => false, chiefReady = () => true } = {}) {
    Object.assign(this, { db, initiative, computer, paired, chiefReady });
  }

  view() {
    const { db, initiative } = this;
    const day = initiative.wall().day, quiet = initiative.quiet();
    const shown = db.all("SELECT key, value FROM metadata WHERE key GLOB 'tour.seen.*'").filter(row => FEATURES.some(feature => row.key === 'tour.seen.' + feature.id));
    const seen = new Set(shown.map(row => row.key.slice('tour.seen.'.length)));
    const chief = initiative.chief();
    const roomReady = db.bots().filter(bot => !bot.deletedAt).length >= 2;
    const canAskChief = this.chiefReady(chief);
    const features = FEATURES.map(feature => ({
      ...feature, seen: seen.has(feature.id),
      available: feature.id === 'rooms' ? roomReady : feature.id === 'pc' || canAskChief,
      used: (feature.id === 'pc' && (this.computer || this.paired())) || useQueries[feature.id].some(sql => Boolean(db.get(sql)))
    }));
    let tip = null;
    if (!quiet && !shown.some(row => row.value === day)) {
      const ready = chief && !initiative.routines.busy(chief.id) && db.get(`SELECT 1 FROM messages WHERE bot_id=?
        AND json_extract(body,'$.role')='user' AND json_extract(body,'$.origin') IS NULL
        AND json_extract(body,'$.status')='complete' LIMIT 1`, chief.id);
      if (ready) tip = features.find(feature => feature.available && !feature.used && !feature.seen) || null;
    }
    return { features, tip, day, quiet };
  }

  show(id) {
    return this.db.transaction(() => {
      const { tip, day } = this.view();
      if (!tip || tip.id !== id) return null;
      this.db.run('INSERT INTO metadata VALUES(?,?)', 'tour.seen.' + id, day);
      return { ...tip, day };
    });
  }
}
