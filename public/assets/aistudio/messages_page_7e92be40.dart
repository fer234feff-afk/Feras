// lib/features/messages/messages_page.dart
// صفحة الرسائل — الهيكل جاهز، تنربط بجداول المحادثات في مرحلة الأصدقاء والرسائل
import 'package:flutter/material.dart';
import '../../core/theme/lux_theme.dart';

class MessagesPage extends StatelessWidget {
  const MessagesPage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('الرسائل')),
      body: ListView(children: [
        const _SystemTile(icon: Icons.notifications_rounded, title: 'إشعارات النظام', subtitle: 'تحديثات FFF KSA'),
        const _SystemTile(icon: Icons.card_giftcard_rounded, title: 'الهدايا', subtitle: 'الهدايا اللي وصلتك'),
        const Divider(height: 24),
        const SizedBox(height: 60),
        Icon(Icons.forum_outlined, size: 56, color: LuxColors.gold.withValues(alpha: 0.6)),
        const SizedBox(height: 12),
        const Text('لا توجد محادثات بعد',
            textAlign: TextAlign.center, style: TextStyle(color: LuxColors.textMuted, fontSize: 15)),
      ]),
    );
  }
}

class _SystemTile extends StatelessWidget {
  const _SystemTile({required this.icon, required this.title, required this.subtitle});
  final IconData icon;
  final String title;
  final String subtitle;
  @override
  Widget build(BuildContext context) {
    return ListTile(
      leading: Container(
        width: 46,
        height: 46,
        decoration: const BoxDecoration(shape: BoxShape.circle, gradient: LuxColors.goldGradient),
        child: Icon(icon, color: Colors.black),
      ),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w700)),
      subtitle: Text(subtitle, style: const TextStyle(color: LuxColors.textMuted)),
    );
  }
}
