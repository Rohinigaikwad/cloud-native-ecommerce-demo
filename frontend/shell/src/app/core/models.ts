export interface Product {
  id: number;
  name: string;
  description: string;
  category: string;
  price: number;
  stock: number;
  emoji: string;
}

export interface CreateOrderRequest {
  productId: number;
  quantity: number;
  customerName: string;
}

export interface Order {
  id: string;
  productId: number;
  productName: string;
  unitPrice: number;
  quantity: number;
  total: number;
  customerName: string;
  status: string;
  createdAt: string;
}
