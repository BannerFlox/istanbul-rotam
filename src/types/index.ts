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

export type CardType = "tam" | "ogrenci" | "sosyal";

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
  aktarma_3_plus: number;
}

export interface TransitFaresConfig {
  currency: string;
  updatedAt: string;
  source: string;
  tam: FareCardTier;
  ogrenci: FareCardTier;
  sosyal: FareCardTier;
  specialLines: {
    metrobus_tam: number;
    metrobus_ogrenci: number;
    metrobus_sosyal: number;
    marmaray_tam: number;
    marmaray_ogrenci: number;
    marmaray_sosyal: number;
  };
}

export interface ToastMessage {
  id: string;
  type: "success" | "error" | "info";
  text: string;
}
