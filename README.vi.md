# pixel-whip

[English](README.md)

![Claude pixel gõ laptop, ăn combo roi và một cú CRIT, được mời cà phê, rồi K.O. vì dép](docs/demo.vi.gif)

## Bản tuỳ biến (fork của hoangvunghi)

Fork từ [hyu758/pixel-whip](https://github.com/hyu758/pixel-whip) (MIT), thêm:

- Thoại dân data: "Query chậm thế!", "OOM nữa à?", "Đang join 755tr…", "Khớp số rồi ạ!"…
- `/whip-stats`: tổng cú đánh, số lần K.O., số ly cà phê qua mọi phiên.
- Thông báo mỗi lần Claude bị K.O.
- Chế độ gắt: lượt làm việc quá 5 phút thì roi tự quất dày gấp đôi.
- Hiện trong **panel riêng** (không đè lên chat), tự mở khi vào phiên; `/whip` để đóng/mở.
- **Sân chơi**: 5 con Claude nhiều màu đi lang thang, 3 người cầm roi đi tìm con nào thì quất con đó.
- Tai hoạ ngẫu nhiên: sét đánh (cháy đen, ZAP!), mây mưa, dép bay, đe rơi.
- Bấm 💢 🩴 ☕ thì cảnh đánh hiện ngay trên dòng đó rồi quay về sân chơi.
- Mặc định tiếng Việt.

Cài bản này:

```
claude plugin marketplace add hoangvunghi/pixel-whip
claude plugin install pixel-whip-custom@pixel-whip-custom-mods
```

Đồ chơi pixel 2D cho Claude Code. Khi Claude làm việc, một cảnh nhỏ hiện dưới dòng "đang nghĩ…" để bạn giục Claude trong lúc chờ.

## Cách chơi

| Nút | Tác dụng |
| --- | --- |
| 💢 | Quất roi, trừ 1 máu |
| 🩴 | Ném dép, trừ 2 máu |
| ☕ | Mời cà phê, hồi 4 máu |

- Các đòn cách nhau dưới 1,6 giây được tính combo. Cứ 5 combo có một cú CRIT, trừ thêm 2 máu.
- Claude có 10 máu. Hết máu là K.O., vài giây sau tỉnh lại đầy máu.
- Roi tự quất 15–30 giây một lần khi Claude đang làm.
- Gõ `/whip` để ẩn hoặc hiện lại.

Mod chỉ để giải trí: không thêm gì vào cuộc trò chuyện, không đọc hay ghi file, không gọi mạng.

## Yêu cầu

Extension Claude Code cho VS Code từ bản 2.1.299. Mod được làm và thử với bản 2.1.354 trên Windows. Terminal không vẽ được cảnh này nên ở đó mod không hiện gì.

## Cài đặt bản tiếng Việt

Chạy trong terminal:

```
claude plugin install pixel-whip --marketplace hyu758/pixel-whip --config language=vi
```

## Đóng góp

Cách chạy thử, kiểm tra và thêm ngôn ngữ nằm ở mục [Contributing](README.md#contributing).

## Giấy phép

[MIT](LICENSE)
