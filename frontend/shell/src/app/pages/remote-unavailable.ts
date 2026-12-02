import { Component } from '@angular/core';

/** Shown when the Products remote cannot be downloaded - the Shell keeps working. */
@Component({
  selector: 'app-remote-unavailable',
  template: `
    <section class="panel">
      <h2 class="error">Products micro-frontend is unavailable</h2>
      <p>The Shell could not load the Products remote. Check that it is running and try again.</p>
    </section>
  `,
})
export class RemoteUnavailable {}
