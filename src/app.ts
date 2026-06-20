import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import fs from 'fs';
import path from 'path';

import sequelize from './db/connection';
import { errorHandler } from './middleware/errorHandler';
import orderOrganizationRoutes from './routes/orderOrganization';
import stockReplyRoutes from './routes/stockReply';
import deliveryHandoverRoutes from './routes/deliveryHandover';
import commonRoutes from './routes';
import { NotFoundError } from './utils/errors';

const app = express();
const PORT = process.env.PORT || 3000;

app.use(helmet());
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(morgan('dev'));

const dataDir = path.join(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

app.get('/health', (_req, res) => {
  res.json({
    success: true,
    message: '牙科供应商订单协同服务运行中',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/organization', orderOrganizationRoutes);
app.use('/api/stock', stockReplyRoutes);
app.use('/api/delivery', deliveryHandoverRoutes);
app.use('/api', commonRoutes);

app.use((_req, _res, next) => {
  next(new NotFoundError('请求的资源不存在'));
});

app.use(errorHandler);

const startServer = async () => {
  try {
    await sequelize.authenticate();
    console.log('✅ 数据库连接成功');

    await sequelize.sync();
    console.log('✅ 数据模型同步完成');

    app.listen(PORT, () => {
      console.log(`\n🚀 牙科供应商订单协同服务已启动`);
      console.log(`📡 服务地址: http://localhost:${PORT}`);
      console.log(`💡 健康检查: http://localhost:${PORT}/health`);
      console.log(`\n📋 API 端点:`);
      console.log(`   订单整理工作区: POST /api/organization/parse`);
      console.log(`   缺货回复工作区: GET  /api/stock/check/:orderId`);
      console.log(`   配送交接工作区: GET  /api/delivery/packing-list`);
      console.log(`\n`);
    });
  } catch (error) {
    console.error('❌ 服务启动失败:', error);
    process.exit(1);
  }
};

startServer();

export default app;
