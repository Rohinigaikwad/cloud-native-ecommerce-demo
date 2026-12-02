import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { Checkout } from './checkout';

const monitor = { id: 3, name: '4K Monitor', description: '', category: 'Displays', price: 349, stock: 12, emoji: '🖥️' };

describe('Checkout', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Checkout],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function createWithProduct() {
    const fixture = TestBed.createComponent(Checkout);
    fixture.componentRef.setInput('id', 3);
    fixture.detectChanges();
    http.expectOne('http://localhost:5000/api/products/3').flush(monitor);
    await fixture.whenStable();
    return fixture;
  }

  async function fillAndSubmit(fixture: Awaited<ReturnType<typeof createWithProduct>>, name: string, qty: number) {
    const el = fixture.nativeElement as HTMLElement;
    const nameInput = el.querySelector<HTMLInputElement>('#name')!;
    const qtyInput = el.querySelector<HTMLInputElement>('#qty')!;
    nameInput.value = name;
    nameInput.dispatchEvent(new Event('input'));
    qtyInput.value = String(qty);
    qtyInput.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
  }

  it('shows the product and calculates the total', async () => {
    const fixture = await createWithProduct();
    const el = fixture.nativeElement as HTMLElement;
    const qty = el.querySelector<HTMLInputElement>('#qty')!;
    qty.value = '2';
    qty.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(el.textContent).toContain('4K Monitor');
    expect(el.querySelector('[data-testid="total"]')?.textContent).toContain('698.00');
  });

  it('posts the order to the gateway and navigates to the confirmation page', async () => {
    const fixture = await createWithProduct();
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    await fillAndSubmit(fixture, 'Demo User', 2);

    const req = http.expectOne('http://localhost:5000/api/orders');
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({ productId: 3, quantity: 2, customerName: 'Demo User' });
    req.flush({ id: 'ORD-1001' });

    expect(navigate).toHaveBeenCalledWith(['/confirmation', 'ORD-1001']);
  });

  it('shows validation errors returned by the Order service', async () => {
    const fixture = await createWithProduct();

    await fillAndSubmit(fixture, 'Demo User', 11);

    http
      .expectOne('http://localhost:5000/api/orders')
      .flush({ errors: { quantity: ['Quantity must be between 1 and 10.'] } }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent).toContain(
      'Quantity must be between 1 and 10.',
    );
  });
});
