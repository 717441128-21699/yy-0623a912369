import sequelize from './connection';
import { models } from '../models';
import { generateId } from '../utils/textUtils';
import { OrderSource, OrderStatus } from '../types/enums';

const seed = async () => {
  try {
    await sequelize.sync({ force: true });
    console.log('数据库同步完成');

    const clinics = [
      {
        id: generateId(),
        name: '康美牙科诊所',
        contactPerson: '张医生',
        phone: '13800138001',
        address: '北京市朝阳区建国路88号',
      },
      {
        id: generateId(),
        name: '雅美口腔医院',
        contactPerson: '李护士',
        phone: '13800138002',
        address: '上海市浦东新区世纪大道100号',
      },
      {
        id: generateId(),
        name: '瑞齿口腔门诊部',
        contactPerson: '王主任',
        phone: '13800138003',
        address: '广州市天河区体育西路50号',
      },
    ];
    await models.Clinic.bulkCreate(clinics);
    console.log('诊所数据已初始化');

    const products = [
      { id: generateId(), standardName: '光固化复合树脂', brand: '3M', spec: 'A2 4g/支', category: '修复材料', unit: '支', aliases: '树脂,补牙树脂,3M树脂,A2' },
      { id: generateId(), standardName: '光固化复合树脂', brand: '3M', spec: 'A3 4g/支', category: '修复材料', unit: '支', aliases: '树脂,补牙树脂,3M树脂,A3' },
      { id: generateId(), standardName: '光固化复合树脂', brand: '3M', spec: 'A1 4g/支', category: '修复材料', unit: '支', aliases: '树脂,补牙树脂,3M树脂,A1' },
      { id: generateId(), standardName: '光固化复合树脂', brand: '科尔', spec: 'A2 4g/支', category: '修复材料', unit: '支', aliases: '科尔树脂,Kerr树脂,替代树脂' },
      { id: generateId(), standardName: '光固化复合树脂', brand: '义获嘉', spec: 'A2 4g/支', category: '修复材料', unit: '支', aliases: '义获嘉树脂,替代树脂' },
      { id: generateId(), standardName: '必兰麻麻醉针头', brand: '必兰', spec: '30G 0.3×21mm 100支/盒', category: '麻醉耗材', unit: '盒', aliases: '麻醉针,必兰针,30G针头,细针' },
      { id: generateId(), standardName: '必兰麻麻醉针头', brand: '必兰', spec: '27G 0.4×21mm 100支/盒', category: '麻醉耗材', unit: '盒', aliases: '麻醉针,必兰针,27G针头,粗针' },
      { id: generateId(), standardName: '斯康杜尼麻醉针头', brand: '斯康杜尼', spec: '30G 0.3×21mm 100支/盒', category: '麻醉耗材', unit: '盒', aliases: '麻醉针,斯康杜尼针,替代麻醉针' },
      { id: generateId(), standardName: '超声洁牙机工作尖', brand: '啄木鸟', spec: 'G1 通用型', category: '牙周器械', unit: '支', aliases: '洁牙头,洗牙头,工作尖,G1尖' },
      { id: generateId(), standardName: '超声洁牙机工作尖', brand: '啄木鸟', spec: 'P1 牙周型', category: '牙周器械', unit: '支', aliases: '洁牙头,洗牙头,工作尖,P1尖' },
      { id: generateId(), standardName: '超声洁牙机工作尖', brand: 'EMS', spec: 'G1 通用型', category: '牙周器械', unit: '支', aliases: '洁牙头,洗牙头,EMS工作尖,替代洁牙头' },
      { id: generateId(), standardName: '一次性口腔检查盘', brand: '双河', spec: '标准型 200套/箱', category: '一次性耗材', unit: '套', aliases: '检查盘,口镜探针,口腔包' },
      { id: generateId(), standardName: '牙科高速手机', brand: 'NSK', spec: 'Pana-Max2 标准头', category: '设备配件', unit: '支', aliases: '高速手机,牙钻,NSK手机' },
      { id: generateId(), standardName: '牙科高速手机', brand: 'WH', spec: 'Alegra TE-95 标准头', category: '设备配件', unit: '支', aliases: '高速手机,牙钻,WH手机,替代手机' },
      { id: generateId(), standardName: '藻酸盐印模材料', brand: '贺利氏', spec: '454g/桶 通用型', category: '印模材料', unit: '桶', aliases: '印模材,藻酸盐,取模粉' },
      { id: generateId(), standardName: '硅橡胶印模材料', brand: '3M', spec: '轻体重体套装', category: '印模材料', unit: '套', aliases: '硅橡胶,加聚型,3M印模材' },
    ];
    await models.Product.bulkCreate(products);
    console.log('产品数据已初始化');

    const inventoryData = [
      { productIndex: 0, quantity: 25, restockDays: null },
      { productIndex: 1, quantity: 18, restockDays: null },
      { productIndex: 2, quantity: 0, restockDays: 7 },
      { productIndex: 3, quantity: 12, restockDays: null },
      { productIndex: 4, quantity: 30, restockDays: null },
      { productIndex: 5, quantity: 40, restockDays: null },
      { productIndex: 6, quantity: 5, restockDays: 3 },
      { productIndex: 7, quantity: 20, restockDays: null },
      { productIndex: 8, quantity: 0, restockDays: 10 },
      { productIndex: 9, quantity: 15, restockDays: null },
      { productIndex: 10, quantity: 8, restockDays: null },
      { productIndex: 11, quantity: 200, restockDays: null },
      { productIndex: 12, quantity: 0, restockDays: 14 },
      { productIndex: 13, quantity: 6, restockDays: null },
      { productIndex: 14, quantity: 35, restockDays: null },
      { productIndex: 15, quantity: 10, restockDays: null },
    ];

    const inventories = inventoryData.map((item) => {
      const restockDate = item.restockDays
        ? new Date(Date.now() + item.restockDays * 24 * 60 * 60 * 1000).toISOString()
        : null;
      return {
        id: generateId(),
        productId: products[item.productIndex].id,
        quantity: item.quantity,
        expectedRestockDate: restockDate,
      };
    });
    await models.Inventory.bulkCreate(inventories);
    console.log('库存数据已初始化');

    const sampleOrderId = generateId();
    await models.Order.create({
      id: sampleOrderId,
      clinicId: clinics[0].id,
      orderSource: OrderSource.WECHAT,
      rawRequest: '3M树脂A2两支、麻醉针30G一盒、洁牙头五支',
      status: OrderStatus.DRAFT,
      handledBy: null,
      customerNote: null,
    });
    console.log('示例订单已创建');

    console.log('\n✅ 所有种子数据初始化完成');
  } catch (error) {
    console.error('种子数据初始化失败:', error);
    process.exit(1);
  } finally {
    await sequelize.close();
  }
};

seed();
