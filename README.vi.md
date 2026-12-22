# clout

[English](README.md)

![Claude pixel ngẫm nghĩ, soi kính lúp, lật sách, gõ laptop, ăn combo roi và một cú CRIT, được mời cà phê, canh thanh tiến trình, rồi K.O. vì dép](docs/demo.vi.gif)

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
- Khi Claude đọc file / sửa code / chạy lệnh thì panel hiện con cua diễn đúng việc đó (lấy từ bản gốc).
- Mặc định tiếng Việt.

Cài bản này:

```
claude plugin marketplace add hoangvunghi/pixel-whip
claude plugin install pixel-whip-custom@pixel-whip-custom-mods
```

Đồ chơi pixel 2D cho Claude Code. Khi Claude làm việc, một cảnh nhỏ hiện dưới dòng "đang nghĩ…" để bạn giục Claude trong lúc chờ. *Clout* trong tiếng Anh là một cú đánh mạnh, và chỉ lệch một âm so với một cái tên quen thuộc.

Mod do người dùng tự làm, không thuộc Anthropic.

## Cách chơi

| Nút | Tác dụng |
| --- | --- |
| 💢 | Quất roi, trừ 1 máu |
| 🩴 | Ném dép, trừ 2 máu |
| ☕ | Mời cà phê, hồi 4 máu |

- Các đòn cách nhau dưới 1,6 giây được tính combo. Cứ 5 combo có một cú CRIT, trừ thêm 2 máu.
- Claude có 10 máu. Hết máu là K.O., vài giây sau tỉnh lại đầy máu.
- Roi tự quất 15–30 giây một lần khi Claude đang làm.
- Claude diễn đúng việc đang làm: hiện `...` khi nghĩ, soi kính lúp hoặc lật sách khi đọc file, gõ laptop khi sửa code, canh thanh tiến trình khi chạy lệnh. Lúc chỉ đang nghĩ, Claude còn đi dạo, huýt sáo hay ngủ gật.
- Gõ `/clout` để ẩn hoặc hiện lại.

Mod chỉ để giải trí: không thêm gì vào cuộc trò chuyện, không đọc hay ghi file, không gọi mạng. Để biết Claude đang làm gì, mod ghi nhận loại tool đang chạy, và không bao giờ thay đổi lệnh hay quyền.

## Yêu cầu

Extension Claude Code cho VS Code từ bản 2.1.299. Mod được làm và thử với bản 2.1.354 trên Windows. Terminal không vẽ được cảnh này nên ở đó mod không hiện gì.

## Cài đặt bản tiếng Việt

Chạy trong terminal:

```
claude plugin install clout --marketplace hyu758/clout --config language=vi
```

### Nếu đang dùng pixel-whip

Trước bản 1.3.0 mod này tên là pixel-whip. Cài clout như trên, rồi gỡ bản cũ:

```
claude plugin uninstall pixel-whip@pixel-whip-mods
claude plugin marketplace remove pixel-whip-mods
```

## Đóng góp

Cách chạy thử, kiểm tra và thêm ngôn ngữ nằm ở mục [Contributing](README.md#contributing).

## Giấy phép

[MIT](LICENSE)
