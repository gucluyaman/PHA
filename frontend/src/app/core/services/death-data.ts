import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface DailyDeath {
  city: string;
  date: string;
  deaths: number;
}

@Injectable({
  providedIn: 'root',
})
export class DeathData {
  private http = inject(HttpClient);

  private readonly dataUrl = 'data/daily-deaths-6cities.json';

  getDailyDeaths(): Observable<DailyDeath[]> {
    return this.http.get<DailyDeath[]>(this.dataUrl);
  }
}
