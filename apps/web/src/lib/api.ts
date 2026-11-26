export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8080";

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    throw new ApiError(res.status, `${init?.method ?? "GET"} ${path} failed: ${res.status}`);
  }
  return (await res.json()) as T;
}

export type HealthResponse = { status: "ok"; version: string };

export type Me = { id: number; nickname: string; avatarUrl: string | null };

/** 지금 로그인한 사람. 로그인 안 했으면 null (서버가 401을 돌려준 경우) */
export async function fetchMe(): Promise<Me | null> {
  try {
    return await apiFetch<Me>("/api/me");
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) return null;
    throw e;
  }
}

export async function logout(): Promise<void> {
  await fetch(`${API_BASE_URL}/api/auth/logout`, { method: "POST", credentials: "include" });
}

export type Role = "organizer" | "member";

export type Member = { id: number; nickname: string; avatarUrl: string | null; role: Role };

export type Trip = {
  id: number;
  title: string;
  city: string | null;
  startDate: string | null; // "2027-01-10"
  endDate: string | null;
  baseCurrency: string;
  inviteCode: string;
  myRole: Role;
  members: Member[];
};

export type TripSummary = Pick<Trip, "id" | "title" | "city" | "startDate" | "endDate" | "myRole"> & {
  memberCount: number;
};

export type InvitePreview = Pick<Trip, "title" | "city" | "startDate" | "endDate"> & {
  organizerNickname: string;
  memberCount: number;
};

export type CreateTripInput = {
  title: string;
  city?: string;
  startDate?: string;
  endDate?: string;
  baseCurrency?: string;
};

export const createTrip = (input: CreateTripInput) =>
  apiFetch<Trip>("/api/trips", { method: "POST", body: JSON.stringify(input) });

export const fetchMyTrips = () => apiFetch<TripSummary[]>("/api/trips");

export const fetchTrip = (id: string | number) => apiFetch<Trip>(`/api/trips/${id}`);

export const joinInvite = (code: string) =>
  apiFetch<{ tripId: number }>(`/api/invites/${encodeURIComponent(code)}/join`, { method: "POST" });

/** 초대 미리보기 (로그인 불필요). 서버 컴포넌트와 OG 이미지에서도 쓴다. 없는 코드면 null */
export async function fetchInvitePreview(code: string): Promise<InvitePreview | null> {
  try {
    return await apiFetch<InvitePreview>(`/api/invites/${encodeURIComponent(code)}`);
  } catch (e) {
    if (e instanceof ApiError && e.status === 404) return null;
    throw e;
  }
}

/**
 * 카카오 로그인 시작 주소. 페이지 이동(링크)으로 열어야 한다.
 * next: 로그인 후 돌아올 경로 (예: 초대 링크 "/invite/ABC123")
 */
export function kakaoLoginUrl(next = "/"): string {
  return `${API_BASE_URL}/api/auth/kakao/login?next=${encodeURIComponent(next)}`;
}
