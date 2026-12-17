// lib/core/theme/lux_theme.dart
// الثيم الفخم: أسود عميق + ذهبي + زجاج خفيف
import 'package:flutter/material.dart';

class LuxColors {
  static const bg = Color(0xFF0A0A0F);
  static const surface = Color(0xFF15141C);
  static const surfaceHigh = Color(0xFF1E1C27);
  static const gold = Color(0xFFD4AF37);
  static const goldLight = Color(0xFFF5DE9A);
  static const goldDark = Color(0xFF9C7A1E);
  static const text = Color(0xFFF7F3E8);
  static const textMuted = Color(0xFF9A96A6);
  static const danger = Color(0xFFE5484D);
  static const online = Color(0xFF3DD68C);

  static const goldGradient = LinearGradient(
    colors: [goldLight, gold, goldDark],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const cardGradient = LinearGradient(
    colors: [Color(0xFF221F2C), Color(0xFF121118)],
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
  );
}

class LuxTheme {
  static ThemeData get dark {
    final base = ThemeData(
      useMaterial3: true,
      brightness: Brightness.dark,
      colorScheme: const ColorScheme.dark(
        primary: LuxColors.gold,
        onPrimary: Colors.black,
        secondary: LuxColors.goldLight,
        surface: LuxColors.surface,
        onSurface: LuxColors.text,
        error: LuxColors.danger,
      ),
      scaffoldBackgroundColor: LuxColors.bg,
    );
    return base.copyWith(
      appBarTheme: const AppBarTheme(
        backgroundColor: LuxColors.bg,
        foregroundColor: LuxColors.text,
        elevation: 0,
        centerTitle: true,
        titleTextStyle: TextStyle(
          color: LuxColors.text,
          fontSize: 18,
          fontWeight: FontWeight.w700,
        ),
      ),
      navigationBarTheme: NavigationBarThemeData(
        backgroundColor: LuxColors.surface,
        indicatorColor: LuxColors.gold.withValues(alpha: 0.16),
        height: 68,
        labelTextStyle: WidgetStateProperty.resolveWith((s) => TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w600,
              color: s.contains(WidgetState.selected)
                  ? LuxColors.gold
                  : LuxColors.textMuted,
            )),
        iconTheme: WidgetStateProperty.resolveWith((s) => IconThemeData(
              color: s.contains(WidgetState.selected)
                  ? LuxColors.gold
                  : LuxColors.textMuted,
            )),
      ),
      tabBarTheme: const TabBarThemeData(
        labelColor: LuxColors.gold,
        unselectedLabelColor: LuxColors.textMuted,
        indicatorColor: LuxColors.gold,
        dividerColor: Colors.transparent,
        labelStyle: TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
      ),
      listTileTheme: const ListTileThemeData(
        iconColor: LuxColors.gold,
        textColor: LuxColors.text,
      ),
      dividerTheme: DividerThemeData(
        color: Colors.white.withValues(alpha: 0.06),
        thickness: 1,
      ),
      dialogTheme: const DialogThemeData(backgroundColor: LuxColors.surfaceHigh),
      snackBarTheme: const SnackBarThemeData(
        backgroundColor: LuxColors.surfaceHigh,
        contentTextStyle: TextStyle(color: LuxColors.text),
      ),
    );
  }
}

/// زر ذهبي متدرج
class GoldButton extends StatelessWidget {
  const GoldButton({super.key, required this.label, required this.onPressed, this.icon});
  final String label;
  final VoidCallback? onPressed;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    return Opacity(
      opacity: onPressed == null ? 0.5 : 1,
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LuxColors.goldGradient,
          borderRadius: BorderRadius.circular(14),
          boxShadow: [
            BoxShadow(color: LuxColors.gold.withValues(alpha: 0.35), blurRadius: 16, offset: const Offset(0, 4)),
          ],
        ),
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            borderRadius: BorderRadius.circular(14),
            onTap: onPressed,
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
              child: Row(mainAxisSize: MainAxisSize.min, children: [
                if (icon != null) ...[Icon(icon, color: Colors.black, size: 20), const SizedBox(width: 8)],
                Text(label, style: const TextStyle(color: Colors.black, fontWeight: FontWeight.w800)),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

/// صورة رمزية بإطار ذهبي
class GoldAvatar extends StatelessWidget {
  const GoldAvatar({super.key, this.url, this.size = 56, this.name});
  final String? url;
  final double size;
  final String? name;

  @override
  Widget build(BuildContext context) {
    final initial = (name != null && name!.isNotEmpty) ? name!.characters.first : '؟';
    return Container(
      width: size,
      height: size,
      padding: const EdgeInsets.all(2.5),
      decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LuxColors.goldGradient),
      child: CircleAvatar(
        backgroundColor: LuxColors.surfaceHigh,
        backgroundImage: (url != null && url!.isNotEmpty) ? NetworkImage(url!) : null,
        child: (url == null || url!.isEmpty)
            ? Text(initial, style: TextStyle(color: LuxColors.gold, fontSize: size * 0.38, fontWeight: FontWeight.w800))
            : null,
      ),
    );
  }
}
