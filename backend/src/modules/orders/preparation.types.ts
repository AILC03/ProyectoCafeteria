export type PreparationAreaDto = {
  id: string;
  name: string;
  isActive: boolean;
  categoryCount: string;
  pendingParts: string;
  pendingOrders: string;
};

export type PreparationPartItemDto = {
  orderItemId: string;
  productName: string;
  quantity: number;
  options: { groupName: string; optionName: string }[];
};

export type PreparationPartDto = {
  id: string;
  orderId: string;
  folio: string;
  customerName: string | null;
  guestName: string | null;
  paidAt: string;
  createdAt: string;
  status: 'PENDING' | 'READY';
  items: PreparationPartItemDto[];
};

export type PreparationPartReadyDto = {
  part: {
    id: string;
    status: 'READY';
    readyAt: string;
  };
  order: {
    id: string;
    folio: string;
    status: 'EN_PREPARACION' | 'LISTO';
    readyAt: string | null;
  };
};
