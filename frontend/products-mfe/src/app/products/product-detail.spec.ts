import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProductApi } from './product-api';
import { ProductDetail } from './product-detail';

describe('ProductDetail', () => {
  it('loads the selected product and links to the Shell checkout', async () => {
    await TestBed.configureTestingModule({
      imports: [ProductDetail],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), ProductApi],
    }).compileComponents();
    const http = TestBed.inject(HttpTestingController);

    const fixture = TestBed.createComponent(ProductDetail);
    fixture.componentRef.setInput('id', 3);
    fixture.detectChanges();
    http.expectOne('http://localhost:5000/api/products/3').flush({
      id: 3, name: '4K Monitor', description: '27-inch', category: 'Displays', price: 349, stock: 12, emoji: '🖥️',
    });
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('h2')?.textContent).toContain('4K Monitor');
    expect(el.querySelector('a.btn')?.getAttribute('href')).toBe('/checkout/3');
    http.verify();
  });
});
