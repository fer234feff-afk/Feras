// lib/features/profile/visitors_page.dart
// من زار حسابي
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/theme/lux_theme.dart';
import '../../core/vip/vip.dart';
import 'profile_data.dart';

class VisitorsPage extends ConsumerWidget {
  const VisitorsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(visitorsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('من زار حسابي')),
      body: RefreshIndicator(
        color: LuxColors.gold,
        onRefresh: () => ref.refresh(visitorsProvider.future),
        child: async.when(
          loading: () => const Center(child: CircularProgressIndicator(color: LuxColors.gold)),
          error: (_, __) => ListView(children: const [
            SizedBox(height: 160),
            Center(child: Text('تعذّر التحميل، اسحب للتحديث', style: TextStyle(color: LuxColors.textMuted))),
          ]),
          data: (list) {
            if (list.isEmpty) {
              return ListView(children: [
                const SizedBox(height: 140),
                Icon(Icons.visibility_outlined, size: 56, color: LuxColors.gold.withValues(alpha: 0.6)),
                const SizedBox(height: 12),
                const Center(
                    child: Text('ما زار أحد ملفك بعد', style: TextStyle(color: LuxColors.textMuted, fontSize: 15))),
              ]);
            }
            return ListView.separated(
              itemCount: list.length,
              separatorBuilder: (_, __) => const Divider(height: 1, indent: 86),
              itemBuilder: (_, i) {
                final v = list[i];
                final lvl = v.user.vipLevel;
                return Padding(
                  padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
                  child: Row(children: [
                    GoldAvatar(url: v.user.avatarUrl, name: v.user.name, size: 58),
                    const SizedBox(width: 14),
                    Expanded(
                      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                        Text(v.user.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(
                                color: nameColorFor(lvl), fontSize: 17, fontWeight: FontWeight.w800)),
                        if (lvl > 0) ...[const SizedBox(height: 4), VipBadge(level: lvl, height: 20)],
                        const SizedBox(height: 4),
                        Text('شاهد ملفك ${timeAgo(v.lastAt)}',
                            style: const TextStyle(color: LuxColors.textMuted, fontSize: 13)),
                      ]),
                    ),
                    Text('الزيارات: ${v.count}',
                        style: const TextStyle(color: LuxColors.textMuted, fontWeight: FontWeight.w700)),
                  ]),
                );
              },
            );
          },
        ),
      ),
    );
  }
}
