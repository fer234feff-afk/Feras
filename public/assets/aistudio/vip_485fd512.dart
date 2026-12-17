// lib/core/vip/vip.dart
// مستويات VIP + شارة VIP + لون الاسم حسب المستوى
import 'package:flutter/material.dart';

class VipLevel {
  const VipLevel(this.level, this.totalPoints, this.keepPoints, this.days);
  final int level;
  final int totalPoints; // النقاط المطلوبة للوصول
  final int keepPoints; // نقاط التجديد خلال المدة
  final int days; // مدة المستوى بالأيام
}

const vipLevels = <VipLevel>[
  VipLevel(1, 500, 200, 90),
  VipLevel(2, 2500, 600, 90),
  VipLevel(3, 10500, 2400, 90),
  VipLevel(4, 30500, 5700, 90),
  VipLevel(5, 65500, 10000, 90),
  VipLevel(6, 120500, 15000, 90),
  VipLevel(7, 210500, 24000, 90),
  VipLevel(8, 360500, 40000, 90),
  VipLevel(9, 660500, 80000, 90),
  VipLevel(10, 1160500, 100000, 90),
  VipLevel(11, 2160500, 120000, 90),
  VipLevel(12, 4160500, 200000, 90),
  VipLevel(13, 7160500, 240000, 90),
  VipLevel(14, 12160500, 400000, 180),
  VipLevel(15, 22160500, 600000, 180),
  VipLevel(16, 42160500, 1200000, 180),
  VipLevel(17, 82160500, 1600000, 180),
  VipLevel(18, 182160500, 2400000, 180),
];

int vipLevelFor(int points) {
  var lvl = 0;
  for (final v in vipLevels) {
    if (points >= v.totalPoints) lvl = v.level;
  }
  return lvl;
}

/// ألوان الشارة حسب المستوى
List<Color> vipColors(int level) {
  if (level >= 16) return const [Color(0xFFFF4FA3), Color(0xFFB0127A)]; // وردي ملكي
  if (level >= 13) return const [Color(0xFFFF7A45), Color(0xFFC2361B)]; // ناري
  if (level >= 10) return const [Color(0xFFB57BFF), Color(0xFF6B2BD9)]; // بنفسجي
  if (level >= 7) return const [Color(0xFF4FC3FF), Color(0xFF1769C2)]; // أزرق
  if (level >= 4) return const [Color(0xFF5BE0A0), Color(0xFF168A55)]; // أخضر
  return const [Color(0xFFB8B8C8), Color(0xFF6E6E80)]; // فضي
}

Color nameColorFor(int level) => level == 0 ? const Color(0xFFF7F3E8) : vipColors(level).first;

class VipBadge extends StatelessWidget {
  const VipBadge({super.key, required this.level, this.height = 22});
  final int level;
  final double height;

  @override
  Widget build(BuildContext context) {
    if (level <= 0) return const SizedBox.shrink();
    final c = vipColors(level);
    return Transform(
      transform: Matrix4.skewX(-0.18),
      alignment: Alignment.center,
      child: Container(
        height: height,
        padding: EdgeInsets.symmetric(horizontal: height * 0.45),
        alignment: Alignment.center,
        decoration: BoxDecoration(
          gradient: LinearGradient(colors: c),
          borderRadius: BorderRadius.circular(height * 0.25),
          border: Border.all(color: const Color(0xFFF5DE9A), width: 1.4),
          boxShadow: [BoxShadow(color: c.first.withValues(alpha: 0.45), blurRadius: 8)],
        ),
        child: Text(
          'V$level',
          style: TextStyle(
            color: Colors.white,
            fontWeight: FontWeight.w900,
            fontStyle: FontStyle.italic,
            fontSize: height * 0.62,
            shadows: const [Shadow(color: Colors.black54, blurRadius: 2, offset: Offset(0, 1))],
          ),
        ),
      ),
    );
  }
}
