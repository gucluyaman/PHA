import { TestBed } from '@angular/core/testing';

import { DeathData } from './death-data';

describe('DeathData', () => {
  let service: DeathData;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(DeathData);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
