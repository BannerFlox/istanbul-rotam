export type IstanbulDistrict =
  | "Kadıköy"
  | "Beşiktaş"
  | "Karaköy"
  | "Üsküdar"
  | "Balat"
  | "Beyoğlu"
  | "Ortaköy"
  | "Diğer";

export interface PostComment {
  id: string;
  postId: string;
  userId: string;
  username: string;
  content: string;
  createdAt: string;
}

export interface PlacePost {
  id: string;
  userId?: string;
  title: string;
  description: string;
  district: IstanbulDistrict | string;
  imageUrl: string;
  lat: number;
  lng: number;
  username: string;
  likes: number;
  likedByMe?: boolean;
  comments?: PostComment[];
  createdAt: string;
  transitTip?: string;
  isMock?: boolean;
}

export interface NewPostPayload {
  title: string;
  description: string;
  district: string;
  imageUrl: string;
  imageFile?: File | null;
  lat: number;
  lng: number;
  username: string;
  transitTip?: string;
}

export interface AuthUserProfile {
  id: string;
  email: string;
  username: string;
}

export interface RailStation {
  id: string;
  name: string;
  line: string;
  type: string;
  status: string;
  lat: number;
  lng: number;
}

export interface IettRoute {
  code: string;
  name: string;
  routeName: string;
  direction: string;
  start: string;
  end: string;
  coordinates: [number, number][];
}

export type CardType = "tam" | "ogrenci" | "ogrenci_30_ustu" | "sosyal";

export type MetrobusTierId =
  | "1"
  | "2"
  | "3"
  | "4-9"
  | "10-15"
  | "16-21"
  | "22-27"
  | "28-33"
  | "34-43+";

export type TransitVehicle =
  | "metro"
  | "bus"
  | "metrobus"
  | "marmaray"
  | "tram"
  | "ferry"
  | "walk";

export interface RouteWaypoint {
  id: string;
  label: string;
  lat: number;
  lng: number;
}

export interface FareCardTier {
  label: string;
  ilk_basim: number;
  aktarma_1: number;
  aktarma_2: number;
  aktarma_3_5: number;
  mavi_kart_aylik: number;
}

export interface MetrobusStopTier {
  id: MetrobusTierId;
  label: string;
  tam: number;
  ogrenci: number;
  ogrenci_30_ustu: number;
  sosyal: number;
}

export interface LimitedUseTicket {
  rides: number;
  label: string;
  price: number;
}

export interface TransitFaresConfig {
  currency: string;
  effectiveDate: string;
  source: string;
  cards: Record<CardType, FareCardTier>;
  metrobusTiers: MetrobusStopTier[];
  limitedUseTickets: LimitedUseTicket[];
}

export type ThemeMode = "dark" | "light";

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  text: string;
}
