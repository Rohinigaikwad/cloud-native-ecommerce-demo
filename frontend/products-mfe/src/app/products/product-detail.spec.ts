import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProductApi } from './product-api';
import { ProductDetail } from './product-detail';

const monitor = {
  id: 3, name: '4K Monitor', description: '27-inch', category: 'Displays', price: 349, stock: 12, emoji: '🖥️',
};

async function setup() {
  await TestBed.configureTestingModule({
    imports: [ProductDetail],
    providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), ProductApi],
  }).compileComponents();
  const http = TestBed.inject(HttpTestingController);
  const fixture = TestBed.createComponent(ProductDetail);
  fixture.componentRef.setInput('id', 3);
  fixture.detectChanges();
  http.expectOne('http://localhost:5000/api/products/3').flush(monitor);
  return { http, fixture, el: fixture.nativeElement as HTMLElement };
}

describe('ProductDetail', () => {
  it('loads the selected product and links to the Shell checkout', async () => {
    const { http, fixture, el } = await setup();
    http.expectOne('http://localhost:5000/api/reviews/product/3').flush({ productId: 3, averageRating: 0, count: 0, reviews: [] });
    await fixture.whenStable();

    expect(el.querySelector('h2')?.textContent).toContain('4K Monitor');
    expect(el.querySelector('a.btn')?.getAttribute('href')).toBe('/checkout/3');
    http.verify();
  });

  it('shows the average rating and reviews from the Review service', async () => {
    const { http, fixture, el } = await setup();
    http.expectOne('http://localhost:5000/api/reviews/product/3').flush({
      productId: 3,
      averageRating: 4.7,
      count: 3,
      reviews: [{ id: 'REV-1', productId: 3, rating: 5, author: 'Lena', comment: 'Sharp picture', createdAt: '' }],
    });
    await fixture.whenStable();

    expect(el.querySelector('[data-testid="rating"]')?.textContent).toContain('4.7 out of 5 (3 reviews)');
    expect(el.querySelector('.review-list')?.textContent).toContain('Lena');
    http.verify();
  });

  it('ignores a late reviews response for a product that is no longer selected', async () => {
    const { http, fixture, el } = await setup();
    const staleReviews = http.expectOne('http://localhost:5000/api/reviews/product/3');

    fixture.componentRef.setInput('id', 1);
    fixture.detectChanges();
    http.expectOne('http://localhost:5000/api/products/1').flush({ ...monitor, id: 1, name: 'Wireless Headphones' });
    http.expectOne('http://localhost:5000/api/reviews/product/1').flush({ productId: 1, averageRating: 4.5, count: 2, reviews: [] });
    staleReviews.flush({ productId: 3, averageRating: 4.7, count: 3, reviews: [] }); // product 3's reply arrives last
    await fixture.whenStable();

    expect(el.querySelector('h2')?.textContent).toContain('Wireless Headphones');
    expect(el.querySelector('[data-testid="rating"]')?.textContent).toContain('4.5 out of 5 (2 reviews)');
    http.verify();
  });

  it('still shows the product when the Review service is down', async () => {
    const { http, fixture, el } = await setup();
    http.expectOne('http://localhost:5000/api/reviews/product/3').flush('down', { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();

    expect(el.querySelector('h2')?.textContent).toContain('4K Monitor');
    expect(el.querySelector('[data-testid="reviews-unavailable"]')).not.toBeNull();
    http.verify();
  });
});
