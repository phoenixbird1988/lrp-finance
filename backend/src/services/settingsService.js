const { Settings } = require('../models');

async function getSettings(session = null) {
  const query = Settings.findOne({ singletonKey: 'GLOBAL' });
  if (session) query.session(session);
  let settings = await query;
  if (!settings) {
    const createOpts = session ? { session } : undefined;
    const docs = await Settings.create([{ singletonKey: 'GLOBAL' }], createOpts);
    settings = docs[0];
  }
  return settings;
}

module.exports = { getSettings };
