import { Injectable, inject, signal } from '@angular/core';
import { AuthStore } from '../auth/auth.store';

export interface MissionLink {
  missionId: number;
  applicationId: number;
  jobId: number;
  jobTitle: string;
  counterpart: string;
}

/**
 * Remembers, in this browser, which mission belongs to which accepted application.
 *
 * Why: the backend has no "my missions" list yet (contract B2), and MissionResponseDto carries
 * only the application id. A mission's id is known when the customer creates it (POST
 * /api/missions/applications/{id}) or when someone opens it by number. This registry keeps
 * that link so the Missions pages can show the job title and open the mission again.
 * It is a per-device convenience only; the backend remains the source of truth.
 */
@Injectable({ providedIn: 'root' })
export class MissionRegistry {
  private readonly auth = inject(AuthStore);
  readonly links = signal<MissionLink[]>([]);

  constructor() {
    this.links.set(this.read());
  }

  private key() {
    return `jfm.missions.${this.auth.user()?.userId ?? 'anon'}`;
  }
  private read(): MissionLink[] {
    try {
      return JSON.parse(localStorage.getItem(this.key()) ?? '[]') as MissionLink[];
    } catch {
      return [];
    }
  }

  reload() {
    this.links.set(this.read());
  }

  byApplication(applicationId: number): MissionLink | undefined {
    return this.links().find((l) => l.applicationId === applicationId);
  }
  byMission(missionId: number): MissionLink | undefined {
    return this.links().find((l) => l.missionId === missionId);
  }

  remember(link: MissionLink) {
    const next = [link, ...this.read().filter((l) => l.missionId !== link.missionId && l.applicationId !== link.applicationId)].slice(0, 200);
    this.links.set(next);
    try {
      localStorage.setItem(this.key(), JSON.stringify(next));
    } catch {
      /* the link still works for this visit */
    }
  }
}
