import { db } from './database';
import fs from 'fs';
import path from 'path';

const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const sequelize = {
  authenticate: () => db.authenticate(),
  sync: (options?: { force?: boolean }) => {
    if (options?.force) {
      db.reset();
    }
    return db.sync();
  },
  close: () => Promise.resolve(),
};

export default sequelize;
