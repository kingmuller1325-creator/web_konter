import { BadRequestException } from '@nestjs/common';
import { Decimal } from '@prisma/client/runtime/library';

import { TransactionsService } from './transactions.service';
import { CreateTransactionDto } from './dto/create-transaction.dto';

const OUTLET_ID = 'outlet-1';
const CASHIER_ID = 'cashier-1';
const PRODUCT_ID = '11111111-1111-4111-8111-111111111111';
const SHIFT_ID = '22222222-2222-4222-8222-222222222222';
const CLIENT_TXN_ID = '33333333-3333-4333-8333-333333333333';

function createDto(): CreateTransactionDto {
  return {
    clientTxnId: CLIENT_TXN_ID,
    shiftId: SHIFT_ID,
    items: [{ productId: PRODUCT_ID, qty: 2, unitPrice: 35000, discount: 0 }],
    payments: [{ method: 'CASH', amount: 70000 }],
    discount: 0,
    paymentMethod: 'CASH',
  } as CreateTransactionDto;
}

describe('TransactionsService', () => {
  let service: TransactionsService;
  let prisma: any;

  const product = {
    id: PRODUCT_ID,
    outletId: OUTLET_ID,
    sku: 'SKU-1',
    name: 'Produk Uji',
    stockQty: 10,
    minStock: 2,
    costPrice: new Decimal(15000),
    sellPrice: new Decimal(35000),
    isDigital: false,
    isActive: true,
  };

  const completedTransaction = {
    id: 'txn-1',
    clientTxnId: CLIENT_TXN_ID,
    outletId: OUTLET_ID,
    cashierId: CASHIER_ID,
    shiftId: SHIFT_ID,
    status: 'COMPLETED',
    subtotal: new Decimal(70000),
    discount: new Decimal(0),
    total: new Decimal(70000),
    paymentMethod: 'CASH',
    createdAt: new Date('2026-12-18T00:00:00.000Z'),
    items: [
      {
        id: 'item-1',
        transactionId: 'txn-1',
        productId: PRODUCT_ID,
        productName: 'Produk Uji',
        productSku: 'SKU-1',
        qty: 2,
        unitPrice: new Decimal(35000),
        costPrice: new Decimal(15000),
        discount: new Decimal(0),
        subtotal: new Decimal(70000),
      },
    ],
    payments: [
      {
        id: 'pay-1',
        transactionId: 'txn-1',
        method: 'CASH',
        amount: new Decimal(70000),
        createdAt: new Date('2026-12-18T00:00:00.000Z'),
      },
    ],
  };

  beforeEach(() => {
    prisma = {
      transaction: {
        findFirst: jest.fn(),
        findMany: jest.fn(),
        count: jest.fn(),
        create: jest.fn().mockResolvedValue({ id: 'txn-1' }),
        update: jest.fn(),
      },
      transactionItem: { createMany: jest.fn() },
      payment: { createMany: jest.fn() },
      product: {
        findMany: jest.fn().mockResolvedValue([product]),
        findUnique: jest.fn().mockResolvedValue(product),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn(),
      },
      stockMovement: { create: jest.fn() },
      shift: {
        findFirst: jest.fn().mockResolvedValue({ id: SHIFT_ID, outletId: OUTLET_ID, status: 'OPEN' }),
        update: jest.fn(),
      },
      customer: { findFirst: jest.fn() },
      auditLog: { create: jest.fn() },
      $transaction: jest.fn(async (callback: (tx: any) => Promise<any>) => callback(prisma)),
    };

    service = new TransactionsService(prisma);
  });

  it('menurunkan stok dan mencatat pergerakan OUT saat transaksi dibuat', async () => {
    prisma.transaction.findFirst
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(completedTransaction);

    const result = await service.create(OUTLET_ID, createDto(), CASHIER_ID);

    expect(result.idempotent).toBe(false);
    expect(prisma.transaction.findFirst).toHaveBeenCalledTimes(2);
    expect(prisma.product.updateMany).toHaveBeenCalledWith({
      where: { id: PRODUCT_ID, stockQty: { gte: 2 } },
      data: { stockQty: { decrement: 2 } },
    });
    expect(prisma.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          productId: PRODUCT_ID,
          type: 'OUT',
          qty: -2,
          refType: 'transaction',
          refId: 'txn-1',
        }),
      }),
    );
    expect(prisma.shift.update).toHaveBeenCalledWith({
      where: { id: SHIFT_ID },
      data: { expectedCash: { increment: 70000 } },
    });
  });

  it('mengembalikan transaksi yang sudah ada untuk clientTxnId yang sama (idempoten)', async () => {
    prisma.transaction.findFirst.mockResolvedValueOnce(completedTransaction);

    const result = await service.create(OUTLET_ID, createDto(), CASHIER_ID);

    expect(result.idempotent).toBe(true);
    expect(result.clientTxnId).toBe(CLIENT_TXN_ID);
    expect(prisma.product.findMany).not.toHaveBeenCalled();
    expect(prisma.product.updateMany).not.toHaveBeenCalled();
  });

  it('menolak transaksi jika shift tidak valid atau sudah ditutup', async () => {
    prisma.transaction.findFirst.mockResolvedValueOnce(null);
    prisma.shift.findFirst.mockResolvedValueOnce(null);

    await expect(service.create(OUTLET_ID, createDto(), CASHIER_ID)).rejects.toThrow(
      new BadRequestException('Shift tidak valid atau sudah ditutup'),
    );
    expect(prisma.product.findMany).not.toHaveBeenCalled();
  });

  it('mengembalikan stok dan mencatat pergerakan IN saat transaksi dibatalkan', async () => {
    prisma.transaction.findFirst.mockResolvedValueOnce(completedTransaction);

    const result = await service.void(OUTLET_ID, 'txn-1', 'Salah input pelanggan', CASHIER_ID);

    expect(result.message).toBe('Transaksi berhasil dibatalkan');
    expect(prisma.transaction.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'txn-1' },
        data: expect.objectContaining({ status: 'VOIDED', voidReason: 'Salah input pelanggan' }),
      }),
    );
    expect(prisma.product.update).toHaveBeenCalledWith({
      where: { id: PRODUCT_ID },
      data: { stockQty: { increment: 2 } },
    });
    expect(prisma.stockMovement.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          productId: PRODUCT_ID,
          type: 'IN',
          qty: 2,
          refType: 'return',
          refId: 'txn-1',
        }),
      }),
    );
    expect(prisma.shift.update).toHaveBeenCalledWith({
      where: { id: SHIFT_ID },
      data: { expectedCash: { decrement: 70000 } },
    });
  });
});
