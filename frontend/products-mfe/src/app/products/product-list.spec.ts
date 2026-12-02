import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProductApi } from './product-api';
import { ProductList } from './product-list';

describe('ProductList', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductList],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), ProductApi],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads products through the API Gateway and renders them', async () => {
    const fixture = TestBed.createComponent(ProductList);
    http.expectOne('http://localhost:5000/api/products').flush([
      { id: 1, name: 'Wireless Headphones', description: '', category: 'Audio', price: 129.99, stock: 5, emoji: '🎧' },
      { id: 2, name: 'Mechanical Keyboard', description: '', category: 'Accessories', price: 89.5, stock: 5, emoji: '⌨️' },
    ]);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('article.card').length).toBe(2);
    expect(el.textContent).toContain('Wireless Headphones');
    expect(el.querySelector('[data-testid="product-1"] a')?.getAttribute('href')).toBe('/products/1');
  });

  it('shows an error when the gateway is unreachable', async () => {
    const fixture = TestBed.createComponent(ProductList);
    http.expectOne('http://localhost:5000/api/products').flush('down', { status: 502, statusText: 'Bad Gateway' });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent).toContain(
      'Could not load products',
    );
  });
});
