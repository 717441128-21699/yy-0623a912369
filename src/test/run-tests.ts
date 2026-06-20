import sequelize from '../db/connection';
import { models } from '../models';
import { generateId } from '../utils/textUtils';
import { OrderSource, OrderStatus, DeliveryPriority, DeliveryStatus, OrderItemStatus } from '../types/enums';

interface TestResult {
  name: string;
  passed: boolean;
  error?: string;
}

const results: TestResult[] = [];
let testClinicId: string = '';
let testOrderId: string = '';
let firstOrderItemId: string = '';

function logTest(name: string, passed: boolean, error?: string) {
  results.push({ name, passed, error });
  const icon = passed ? '✅' : '❌';
  console.log(`  ${icon} ${name}${error ? ` - ${error}` : ''}`);
}

async function runTests() {
  console.log('\n' + '='.repeat(60));
  console.log('  牙科供应商订单协同服务 - 功能测试');
  console.log('='.repeat(60));

  try {
    await sequelize.authenticate();
    await sequelize.sync({ force: true });
    logTest('数据库连接与初始化', true);
  } catch (e: any) {
    logTest('数据库连接与初始化', false, e.message);
    return;
  }

  console.log('\n📌 步骤1: 初始化基础数据');
  try {
    const clinic = models.Clinic.create({
      id: generateId(),
      name: '测试牙科诊所',
      contactPerson: '张医生',
      phone: '13900001111',
      address: '测试市测试区测试路1号',
    });
    testClinicId = clinic.id;
    logTest('创建测试诊所', true);

    const testProducts = [
      { id: generateId(), standardName: '光固化复合树脂', brand: '3M', spec: 'A2 4g/支', category: '修复材料', unit: '支', aliases: '树脂,补牙树脂,3M树脂,A2' },
      { id: generateId(), standardName: '光固化复合树脂', brand: '3M', spec: 'A3 4g/支', category: '修复材料', unit: '支', aliases: '树脂,补牙树脂,3M树脂,A3' },
      { id: generateId(), standardName: '光固化复合树脂', brand: '科尔', spec: 'A2 4g/支', category: '修复材料', unit: '支', aliases: '科尔树脂,替代树脂' },
      { id: generateId(), standardName: '必兰麻麻醉针头', brand: '必兰', spec: '30G 0.3×21mm 100支/盒', category: '麻醉耗材', unit: '盒', aliases: '麻醉针,必兰针,30G针头' },
      { id: generateId(), standardName: '必兰麻麻醉针头', brand: '必兰', spec: '27G 0.4×21mm 100支/盒', category: '麻醉耗材', unit: '盒', aliases: '麻醉针,27G针头' },
      { id: generateId(), standardName: '斯康杜尼麻醉针头', brand: '斯康杜尼', spec: '30G 0.3×21mm 100支/盒', category: '麻醉耗材', unit: '盒', aliases: '麻醉针,替代麻醉针' },
      { id: generateId(), standardName: '超声洁牙机工作尖', brand: '啄木鸟', spec: 'G1 通用型', category: '牙周器械', unit: '支', aliases: '洁牙头,洗牙头,工作尖,G1' },
      { id: generateId(), standardName: '超声洁牙机工作尖', brand: 'EMS', spec: 'G1 通用型', category: '牙周器械', unit: '支', aliases: '洁牙头,EMS工作尖,替代洁牙头' },
    ];
    models.Product.bulkCreate(testProducts);
    logTest('创建测试产品（8个）', true);

    const testInventories = [
      { id: generateId(), productId: testProducts[0].id, quantity: 20, expectedRestockDate: null },
      { id: generateId(), productId: testProducts[1].id, quantity: 15, expectedRestockDate: null },
      { id: generateId(), productId: testProducts[2].id, quantity: 10, expectedRestockDate: null },
      { id: generateId(), productId: testProducts[3].id, quantity: 30, expectedRestockDate: null },
      { id: generateId(), productId: testProducts[4].id, quantity: 2, expectedRestockDate: new Date(Date.now() + 3 * 86400000).toISOString() },
      { id: generateId(), productId: testProducts[5].id, quantity: 25, expectedRestockDate: null },
      { id: generateId(), productId: testProducts[6].id, quantity: 0, expectedRestockDate: new Date(Date.now() + 10 * 86400000).toISOString() },
      { id: generateId(), productId: testProducts[7].id, quantity: 8, expectedRestockDate: null },
    ];
    models.Inventory.bulkCreate(testInventories);
    logTest('创建测试库存数据', true);
  } catch (e: any) {
    logTest('初始化基础数据', false, e.message);
  }

  console.log('\n📌 步骤2: 订单整理工作区测试');

  const OrderOrganizationService = (await import('../services/OrderOrganizationService')).default;
  const StockReplyService = (await import('../services/StockReplyService')).default;
  const DeliveryHandoverService = (await import('../services/DeliveryHandoverService')).default;

  try {
    const parseResult = await OrderOrganizationService.parseOrderRequest(
      '3M 树脂 A2 两支、麻醉针 30G 一盒、洁牙头五支',
      testClinicId
    );
    testOrderId = parseResult.orderId;
    logTest('解析原始订单文本', parseResult.parsedItems.length === 3);

    if (parseResult.parsedItems.length > 0) {
      logTest(
        '解析数量: 树脂2支/麻醉针1盒/洁牙头5支',
        parseResult.parsedItems[0].quantity === 2 &&
          parseResult.parsedItems[1].quantity === 1 &&
          parseResult.parsedItems[2].quantity === 5
      );

      const resinItem = parseResult.parsedItems[0];
      logTest(
        '自动匹配3M树脂A2',
        resinItem.bestMatch !== null &&
          resinItem.bestMatch.brand === '3M' &&
          resinItem.bestMatch.spec.includes('A2')
      );

      logTest(
        '检测同名不同型号提示（树脂有A2/A3）',
        resinItem.hasConflictingSpecs === true
      );

      const needleItem = parseResult.parsedItems[1];
      logTest(
        '自动匹配必兰麻醉针30G',
        needleItem.bestMatch !== null &&
          needleItem.bestMatch.brand === '必兰' &&
          needleItem.bestMatch.spec.includes('30G')
      );

      const tipItem = parseResult.parsedItems[2];
      logTest(
        '洁牙头匹配啄木鸟G1（库存0）',
        tipItem.bestMatch !== null && tipItem.bestMatch.brand === '啄木鸟'
      );

      logTest(
        '推荐候选产品数量合理（<=5个）',
        parseResult.parsedItems.every((p) => p.candidateMatches.length <= 5)
      );
    }
  } catch (e: any) {
    logTest('订单解析测试', false, e.message);
  }

  try {
    const allProducts = models.Product.findAll();
    const confirmItems = [
      { originalName: '3M 树脂 A2 两支', productId: allProducts[0].id, quantity: 2 },
      { originalName: '麻醉针 30G 一盒', productId: allProducts[3].id, quantity: 1 },
      { originalName: '洁牙头五支', productId: allProducts[6].id, quantity: 5 },
    ];
    const confirmResult = await OrderOrganizationService.confirmOrderItems(
      testOrderId,
      confirmItems
    );
    logTest(
      '客服确认订单项并生成标准明细',
      confirmResult.items.length === 3 &&
        confirmResult.order.status === OrderStatus.CONFIRMED
    );

    if (confirmResult.items.length > 0) {
      firstOrderItemId = confirmResult.items[0].id;
    }
  } catch (e: any) {
    logTest('确认订单项', false, e.message);
  }

  try {
    const searchResult = await OrderOrganizationService.searchProducts('树脂');
    logTest('产品模糊搜索: "树脂"', searchResult.length >= 3);
  } catch (e: any) {
    logTest('产品搜索', false, e.message);
  }

  console.log('\n📌 步骤3: 缺货回复工作区测试');
  try {
    const stockCheck = await StockReplyService.checkOrderStock(testOrderId);
    logTest(
      '库存检查: 检测到缺货项',
      stockCheck.hasOutOfStock === true && stockCheck.stockItems.length === 3
    );

    if (stockCheck.stockItems.length > 0) {
      const outOfStockItem = stockCheck.stockItems.find(
        (i: any) => i.product.brand === '啄木鸟'
      );
      logTest(
        '洁牙头啄木鸟G1: 标记为完全缺货',
        outOfStockItem?.isOutOfStock === true && outOfStockItem?.availableQuantity === 0
      );
      logTest(
        '缺货项显示预计补货日期',
        outOfStockItem?.expectedRestockDate !== null
      );
      logTest(
        '缺货项推荐替代品牌（EMS）',
        outOfStockItem?.alternatives.some(
          (a: any) => a.product.brand === 'EMS' && a.availableQuantity > 0
        ) === true
      );
    }
  } catch (e: any) {
    logTest('库存检查', false, e.message);
  }

  try {
    const order = models.Order.findByPk(testOrderId, {
      include: [{ model: 'orderItems', as: 'items' }],
    });
    if (order?.items && order.items.length >= 3) {
      const allProducts = models.Product.findAll();
      const emsProduct = allProducts.find((p: any) => p.brand === 'EMS');
      const substituteResult = await StockReplyService.handleOutOfStock({
        orderItemId: order.items[2].id,
        action: 'substitute',
        substituteProductId: emsProduct.id,
        substituteNote: '啄木鸟缺货，已更换EMS品牌同规格',
      });
      logTest(
        '缺货处理: 选择替代品牌',
        substituteResult.status === OrderItemStatus.SUBSTITUTED &&
          substituteResult.substituteNote?.includes('EMS') === true
      );

      const splitResult = await StockReplyService.handleOutOfStock({
        orderItemId: order.items[1].id,
        action: 'split',
        splitShipmentDate: new Date(Date.now() + 5 * 86400000),
      });
      logTest(
        '缺货处理: 选择拆单发货',
        splitResult.status === OrderItemStatus.SPLIT_SHIPMENT &&
          splitResult.splitShipmentDate !== null
      );
    }
  } catch (e: any) {
    logTest('缺货处理', false, e.message);
  }

  try {
    const reply = await StockReplyService.generateReply(testOrderId);
    logTest(
      '生成给诊所的回复文本',
      reply.fullText.length > 100 &&
        reply.confirmedItems.length >= 1 &&
        reply.outOfStockItems.length >= 1
    );
    logTest(
      '回复中包含已确认发货项',
      reply.confirmedItems.some((c: any) => c.name.includes('树脂'))
    );
    logTest(
      '回复中包含缺货说明与替代方案',
      reply.outOfStockItems.some((o: any) => o.alternatives.length > 0)
    );
    logTest(
      '回复包含拆单发货建议',
      reply.splitShipmentSuggestion !== null ||
        reply.fullText.includes('拆单')
    );
    logTest(
      '回复包含礼貌问候与结束语',
      reply.greeting.length > 0 && reply.closing.length > 0
    );
  } catch (e: any) {
    logTest('生成回复文本', false, e.message);
  }

  try {
    const handled = await StockReplyService.markStockHandled(testOrderId, '客户已确认替代方案和拆单');
    logTest(
      '完成缺货处理并流转到配送',
      handled.status === OrderStatus.READY_FOR_DELIVERY
    );
  } catch (e: any) {
    logTest('完成缺货处理', false, e.message);
  }

  console.log('\n📌 步骤4: 配送交接工作区测试');
  try {
    const readyOrders = await DeliveryHandoverService.getOrdersReadyForDelivery();
    logTest(
      '待配送列表包含刚确认的订单',
      readyOrders.some((o: any) => o.order.id === testOrderId)
    );
  } catch (e: any) {
    logTest('待配送订单列表', false, e.message);
  }

  try {
    const handover = await DeliveryHandoverService.getDeliveryHandover(testOrderId);
    logTest(
      '获取配送交接单详情',
      handover.items.length > 0 && handover.delivery.priority === DeliveryPriority.ROUTINE
    );
  } catch (e: any) {
    logTest('获取配送交接单', false, e.message);
  }

  try {
    const updated = await DeliveryHandoverService.setDeliveryPriority(
      testOrderId,
      DeliveryPriority.URGENT_SURGERY,
      '下午2点手术必须送达'
    );
    logTest(
      '标注紧急程度: 下午手术前必须到',
      updated.priority === DeliveryPriority.URGENT_SURGERY &&
        updated.deliveryNote === '下午2点手术必须送达'
    );
  } catch (e: any) {
    logTest('设置配送优先级', false, e.message);
  }

  try {
    const allProducts = models.Product.findAll();
    const normalOrder = models.Order.create({
      id: generateId(),
      clinicId: testClinicId,
      rawRequest: '一次性检查盘 50套',
      orderSource: OrderSource.PHONE,
      status: OrderStatus.READY_FOR_DELIVERY,
      handledBy: null,
      customerNote: null,
    });
    models.OrderItem.create({
      id: generateId(),
      orderId: normalOrder.id,
      productId: allProducts[0].id,
      originalName: '一次性检查盘50套',
      quantity: 50,
      unitPrice: 0,
      status: OrderItemStatus.CONFIRMED,
      substituteProductId: null,
      substituteNote: null,
      splitShipmentDate: null,
    });
    await DeliveryHandoverService.getDeliveryHandover(normalOrder.id);
    await DeliveryHandoverService.setDeliveryPriority(
      normalOrder.id,
      DeliveryPriority.NEXT_DELIVERY
    );

    const packingList = await DeliveryHandoverService.getWarehousePackingList();
    logTest(
      '仓库打包单按紧急程度排序（手术急单在前）',
      packingList.length >= 2 &&
        packingList[0].priority === DeliveryPriority.URGENT_SURGERY &&
        packingList[packingList.length - 1].priority === DeliveryPriority.NEXT_DELIVERY
    );
    logTest(
      '打包单包含诊所名称、地址、电话',
      packingList[0].clinicName.length > 0 &&
        packingList[0].clinicAddress.length > 0 &&
        packingList[0].clinicPhone.length > 0
    );
    logTest(
      '打包单明细标注替代/拆单备注',
      packingList.some(
        (p: any) => p.items.some((i: any) => i.isSubstitute === true || i.note !== null)
      )
    );
  } catch (e: any) {
    logTest('仓库打包单', false, e.message);
  }

  try {
    const packingResult = await DeliveryHandoverService.updateDeliveryStatus(
      testOrderId,
      DeliveryStatus.PACKING,
      { packedBy: '仓库王师傅' }
    );
    logTest(
      '配送状态流转: 待打包 → 打包中',
      packingResult.delivery.status === DeliveryStatus.PACKING &&
        packingResult.delivery.packedBy === '仓库王师傅' &&
        packingResult.delivery.packedAt !== null
    );

    const dispatchResult = await DeliveryHandoverService.updateDeliveryStatus(
      testOrderId,
      DeliveryStatus.DISPATCHED,
      { driverName: '李司机', driverPhone: '13800002222' }
    );
    logTest(
      '配送状态流转: 打包中 → 已出库',
      dispatchResult.delivery.status === DeliveryStatus.DISPATCHED &&
        dispatchResult.delivery.driverName === '李司机' &&
        dispatchResult.order.status === OrderStatus.IN_DELIVERY
    );

    const deliveredResult = await DeliveryHandoverService.updateDeliveryStatus(
      testOrderId,
      DeliveryStatus.DELIVERED
    );
    logTest(
      '配送状态流转: 已出库 → 已送达',
      deliveredResult.delivery.status === DeliveryStatus.DELIVERED &&
        deliveredResult.delivery.deliveredAt !== null &&
        deliveredResult.order.status === OrderStatus.DELIVERED
    );
  } catch (e: any) {
    logTest('配送状态流转', false, e.message);
  }

  console.log('\n' + '='.repeat(60));
  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  const failed = total - passed;
  console.log(`\n📊 测试结果: ${passed}/${total} 通过 ${failed > 0 ? `(❌ 失败 ${failed} 个)` : '✅ 全部通过'}`);

  if (failed > 0) {
    console.log('\n❌ 失败的测试:');
    results
      .filter((r) => !r.passed)
      .forEach((r) => {
        console.log(`   - ${r.name}: ${r.error}`);
      });
  }

  console.log('\n');
  await sequelize.close();

  process.exit(failed > 0 ? 1 : 0);
}

runTests().catch((e) => {
  console.error('测试执行异常:', e);
  process.exit(1);
});
