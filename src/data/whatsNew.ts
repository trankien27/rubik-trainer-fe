export type WhatsNewCategory = 'all' | 'timer' | 'cfop' | 'solo' | 'community' | 'ui';

export interface WhatsNewItem {
  id: string;
  version: string;
  date: string;
  badge: string;
  category: Exclude<WhatsNewCategory, 'all'>;
  title: string;
  summary: string;
  image?: string;
  steps: string[];
  actionLabel?: string;
  actionPath?: string;
}

export const LATEST_WHATS_NEW_VERSION = '2.4.0';
export const WHATS_NEW_STORAGE_KEY = 'rubik_trainer_seen_whats_new_v';

export const WHATS_NEW_CATEGORIES: Array<{ id: WhatsNewCategory; label: string }> = [
  { id: 'all', label: 'Tất cả' },
  { id: 'timer', label: 'Timer' },
  { id: 'cfop', label: 'CFOP & OLL/PLL' },
  { id: 'community', label: 'Daily & BXH' },
  { id: 'solo', label: 'Solo 1v1' },
  { id: 'ui', label: 'Giao diện' },
];

export const WHATS_NEW_ITEMS: WhatsNewItem[] = [
  {
    id: 'll-combo-analyzer',
    version: 'v2.4',
    date: 'Mới nhất',
    badge: 'MỚI • PHÂN TÍCH',
    category: 'cfop',
    title: 'Combo OLL + PLL Trainer & Top Cặp Chậm Nhất',
    summary:
      'Tự động sinh Setup ngược chính xác 100% cho mọi cặp trong 57 OLL × 21 PLL (kèm AUF ngẫu nhiên), đo thời gian Khảo sát (Inspection) + Tổng LL để chỉ ra đúng các cặp combo bạn làm chậm nhất.',
    image: '/whats-new/cfop-combo.jpg',
    steps: [
      'Mở mục Luyện tập → chọn "Luyện Combo LL" (hoặc từ Cẩm nang CFOP).',
      'Tráo khối đã giải sẵn theo chuỗi Setup ngược (chế độ Ẩn đáp án giúp luyện nhận diện như thi thật, có thể bật khối 3D kiểm tra).',
      'Bấm Space để khảo sát 15s (tự đo ms khảo sát) và giải trọn cặp OLL + PLL → xem bảng "Top Cặp Combo Chậm Nhất" bên phải và bấm "Luyện" 1 chạm.',
    ],
    actionLabel: 'Mở Combo OLL + PLL',
    actionPath: '/cfop/combo',
  },
  {
    id: 'timer-pro-upgrades',
    version: 'v2.4',
    date: 'Mới nhất',
    badge: 'NÂNG CẤP TIMER',
    category: 'timer',
    title: 'CFOP 4 Pha, Scramble 3D, Đua mốc PB/Ao5 & Focus Mode',
    summary:
      'Biến đồng hồ WCA thành trung tâm luyện tốc độ thực thụ: tách 4 pha Cross–F2L–OLL–PLL tự chẩn đoán điểm nghẽn, tua từng nước Scramble trên khối 3D, thanh Đua mốc (Pace) theo Ao5/PB và hiệu ứng ăn mừng khi phá PB.',
    image: '/whats-new/timer-bento.jpg',
    steps: [
      'Bấm nút "Cài đặt" trên thẻ Timer để bật "Tách CFOP 4 Pha" (Cross → F2L → OLL → PLL) và xem gợi ý luyện pha đang bị chậm.',
      'Chuyển sang tab "2D / 3D" ở cột bên phải để xem khối 3D xoay từng bước theo chuỗi Scramble.',
      'Chọn "Đua mốc (Pace): Ao5 / PB" để hiện thanh tiến độ xem lượt này đang sub hay quá mốc, và giữ Space để vào Focus Mode tự làm mờ toàn bộ thanh menu.',
    ],
    actionLabel: 'Trải nghiệm Timer ngay',
    actionPath: '/timer',
  },
  {
    id: 'daily-ao5-share-card',
    version: 'v2.4',
    date: 'Mới nhất',
    badge: 'CỘNG ĐỒNG',
    category: 'community',
    title: 'Daily Ao5 Toàn Server & Xuất Thẻ Thành Tích PNG',
    summary:
      'Mỗi ngày toàn bộ người chơi giải chung đúng 5 scramble cố định (reset 00:00 giờ VN) để đua BXH Ngày, kèm nút Share Card xuất ảnh PNG Bento Glass đẹp để khoe PB hoặc thứ hạng.',
    image: '/whats-new/daily-themes.jpg',
    steps: [
      'Chọn mục "Daily Ao5" trên thanh điều hướng để giải đủ 5 lượt chung của hôm nay và gửi lên BXH Ngày.',
      'Sau mỗi lượt giải trên Timer, Daily Ao5 hoặc Solo 1v1, bấm "Share Card" để copy ảnh PNG vào clipboard hoặc tải xuống máy.',
    ],
    actionLabel: 'Thử thách Daily Ao5 hôm nay',
    actionPath: '/daily',
  },
  {
    id: 'solo-spectator-mode',
    version: 'v2.4',
    date: 'Mới nhất',
    badge: 'SOLO 1v1',
    category: 'solo',
    title: 'Chế Độ Khán Giả Trực Tiếp (Spectator Mode)',
    summary:
      'Gửi link phòng Solo 1v1 để bạn bè vào xem trực tiếp tỉ số, scramble, trạng thái từng người chơi và diễn biến các ván theo thời gian thực.',
    steps: [
      'Trong phòng Solo Online, bấm "Link xem live" để copy đường dẫn dạng ?watch=MÃ_PHÒNG gửi cho bạn bè.',
      'Hoặc tại sảnh Solo 1v1, nhập mã phòng 6 ký tự rồi bấm "Xem trực tiếp" thay vì "Vào phòng chiến".',
    ],
    actionLabel: 'Mở Solo 1v1',
    actionPath: '/solo',
  },
  {
    id: 'bento-themes-admin-mode',
    version: 'v2.3',
    date: 'Gần đây',
    badge: 'GIAO DIỆN',
    category: 'ui',
    title: 'Giao Diện Bento Glass, 7 Theme & Chọn Chế Độ Admin/User',
    summary:
      'Nâng cấp giao diện mặc định sang phong cách Bento Glass kính mờ hiện đại; Admin có thể đổi giữa 7 mẫu giao diện toàn hệ thống và chọn vào bằng Admin hay User ngay lúc đăng nhập.',
    steps: [
      'Tài khoản Admin sau khi đăng nhập sẽ có hộp chọn "Vào bằng Admin" hoặc "Vào bằng User".',
      'Trong trang Admin Dashboard → mục "Mẫu giao diện hệ thống" cho phép đổi tức thì giữa Bento Glass, Obsidian Pro, Swiss Precision, Telemetry HUD, Warm Paper, Neo-Brutal 2.0 và Classic.',
    ],
  },
];

export function hasUnseenWhatsNew(): boolean {
  try {
    return localStorage.getItem(WHATS_NEW_STORAGE_KEY) !== LATEST_WHATS_NEW_VERSION;
  } catch {
    return false;
  }
}

export function markWhatsNewSeen() {
  try {
    localStorage.setItem(WHATS_NEW_STORAGE_KEY, LATEST_WHATS_NEW_VERSION);
  } catch {
    // ignore storage errors
  }
}
