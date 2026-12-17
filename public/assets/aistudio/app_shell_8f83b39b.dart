// lib/core/routing/app_shell.dart
// القائمة السفلية: الغرف - استكشاف - (زر الوسط: غرفتي) - الرسائل - حسابي
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../theme/lux_theme.dart';
import '../../features/rooms/rooms_home_page.dart';
import '../../features/messages/messages_page.dart';
import '../../features/profile/me_page.dart';

final currentTabProvider = StateProvider<int>((ref) => 0);

class AppShell extends ConsumerWidget {
  const AppShell({super.key});

  static const _pages = <Widget>[
    RoomsHomePage(),
    // TODO المرحلة 3: صفحة الاستكشاف (القصص واللحظات)
    _SimplePage(title: 'استكشاف'),
    MessagesPage(),
    MePage(),
  ];

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final index = ref.watch(currentTabProvider);
    void go(int i) => ref.read(currentTabProvider.notifier).state = i;

    return Scaffold(
      extendBody: true,
      body: IndexedStack(index: index, children: _pages),
      bottomNavigationBar: _LuxBottomBar(
        index: index,
        onTap: go,
        onCenter: () async {
          final room = await ref.read(myRoomProvider.future);
          if (room != null && context.mounted) openRoom(context, room);
        },
      ),
    );
  }
}

class _LuxBottomBar extends StatelessWidget {
  const _LuxBottomBar({required this.index, required this.onTap, required this.onCenter});
  final int index;
  final ValueChanged<int> onTap;
  final VoidCallback onCenter;

  @override
  Widget build(BuildContext context) {
    final bottom = MediaQuery.paddingOf(context).bottom;
    return SizedBox(
      height: 74 + bottom,
      child: Stack(clipBehavior: Clip.none, alignment: Alignment.bottomCenter, children: [
        Container(
          height: 64 + bottom,
          padding: EdgeInsets.only(bottom: bottom),
          decoration: BoxDecoration(
            color: LuxColors.surface.withValues(alpha: 0.97),
            border: Border(top: BorderSide(color: LuxColors.gold.withValues(alpha: 0.18))),
          ),
          child: Row(children: [
            _Item(icon: Icons.graphic_eq_rounded, label: 'الغرف', selected: index == 0, onTap: () => onTap(0)),
            _Item(icon: Icons.explore_rounded, label: 'استكشاف', selected: index == 1, onTap: () => onTap(1)),
            const SizedBox(width: 84),
            _Item(icon: Icons.chat_bubble_rounded, label: 'الرسائل', selected: index == 2, onTap: () => onTap(2)),
            _Item(icon: Icons.person_rounded, label: 'حسابي', selected: index == 3, onTap: () => onTap(3)),
          ]),
        ),
        Positioned(
          bottom: bottom + 14,
          child: GestureDetector(
            onTap: onCenter,
            child: Container(
              width: 74,
              height: 74,
              padding: const EdgeInsets.all(3),
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                gradient: LuxColors.goldGradient,
                boxShadow: [BoxShadow(color: LuxColors.gold.withValues(alpha: 0.55), blurRadius: 22)],
              ),
              child: Container(
                decoration: const BoxDecoration(shape: BoxShape.circle, color: LuxColors.bg),
                child: const Icon(Icons.castle_rounded, color: LuxColors.gold, size: 36),
              ),
            ),
          ),
        ),
      ]),
    );
  }
}

class _Item extends StatelessWidget {
  const _Item({required this.icon, required this.label, required this.selected, required this.onTap});
  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = selected ? LuxColors.gold : LuxColors.textMuted;
    return Expanded(
      child: InkWell(
        onTap: onTap,
        child: Column(mainAxisAlignment: MainAxisAlignment.center, children: [
          Icon(icon, color: color, size: 26),
          const SizedBox(height: 3),
          Text(label, style: TextStyle(color: color, fontSize: 11, fontWeight: FontWeight.w700)),
        ]),
      ),
    );
  }
}

class _SimplePage extends StatelessWidget {
  const _SimplePage({required this.title});
  final String title;
  @override
  Widget build(BuildContext context) =>
      Scaffold(appBar: AppBar(title: Text(title)), body: const SizedBox.shrink());
}
