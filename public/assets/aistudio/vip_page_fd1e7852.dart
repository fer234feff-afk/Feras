// lib/features/wallet/vip_page.dart
// صفحة VIP + القواعد
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/theme/lux_theme.dart';
import '../../core/vip/vip.dart';
import '../profile/profile_data.dart';
import 'wallet_page.dart';

final _fmt = NumberFormat.decimalPattern('en');

class VipPage extends ConsumerWidget {
  const VipPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final points = (ref.watch(myProfileProvider).valueOrNull?['vip_points'] as num?)?.toInt() ?? 0;
    final level = vipLevelFor(points);
    final next = vipLevels.where((v) => v.level == level + 1).firstOrNull;
    final from = level == 0 ? 0 : vipLevels[level - 1].totalPoints;
    final progress = next == null ? 1.0 : ((points - from) / (next.totalPoints - from)).clamp(0.0, 1.0);

    return Scaffold(
      appBar: AppBar(title: const Text('VIP')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Container(
          padding: const EdgeInsets.all(24),
          decoration: BoxDecoration(
            color: LuxColors.surface,
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: LuxColors.gold.withValues(alpha: 0.3)),
          ),
          child: Column(children: [
            if (level > 0) VipBadge(level: level, height: 52) else
              const Icon(Icons.workspace_premium_rounded, color: LuxColors.gold, size: 56),
            const SizedBox(height: 14),
            Text(level == 0 ? 'لست VIP بعد' : 'VIP $level',
                style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w900)),
            const SizedBox(height: 18),
            ClipRRect(
              borderRadius: BorderRadius.circular(10),
              child: LinearProgressIndicator(
                value: progress,
                minHeight: 8,
                backgroundColor: LuxColors.surfaceHigh,
                color: LuxColors.gold,
              ),
            ),
            const SizedBox(height: 10),
            Text(
              next == null
                  ? 'وصلت أعلى مستوى'
                  : '${_fmt.format(points - from)} / ${_fmt.format(next.totalPoints - from)} نقطة للوصول إلى VIP ${next.level}',
              style: const TextStyle(color: LuxColors.textMuted),
            ),
          ]),
        ),
        const SizedBox(height: 12),
        const Text('تكسب نقاط VIP من المشتريات المؤهلة.', style: TextStyle(color: LuxColors.textMuted)),
        const SizedBox(height: 12),
        Material(
          color: LuxColors.surface,
          borderRadius: BorderRadius.circular(20),
          child: ListTile(
            shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
            leading: const Icon(Icons.article_rounded, color: LuxColors.gold),
            title: const Text('القواعد', style: TextStyle(fontWeight: FontWeight.w700)),
            trailing: const Icon(Icons.chevron_left_rounded, color: LuxColors.textMuted),
            onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const VipRulesPage())),
          ),
        ),
      ]),
      bottomNavigationBar: Container(
        padding: EdgeInsets.fromLTRB(16, 12, 16, MediaQuery.paddingOf(context).bottom + 12),
        color: LuxColors.surface,
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          if (next != null)
            Text('اجمع ${_fmt.format(next.totalPoints - points)} نقطة VIP إضافية للوصول إلى VIP ${next.level}',
                textAlign: TextAlign.center, style: const TextStyle(color: LuxColors.text)),
          const SizedBox(height: 10),
          SizedBox(
            width: double.infinity,
            child: GoldButton(
              label: 'شراء رصيد',
              onPressed: () =>
                  Navigator.of(context).push(MaterialPageRoute(builder: (_) => const WalletPage())),
            ),
          ),
        ]),
      ),
    );
  }
}

class VipRulesPage extends StatelessWidget {
  const VipRulesPage({super.key});

  @override
  Widget build(BuildContext context) {
    const head = TextStyle(color: LuxColors.textMuted, fontSize: 12, fontWeight: FontWeight.w700);
    return Scaffold(
      appBar: AppBar(title: const Text('القواعد')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        Container(
          decoration: BoxDecoration(
            color: LuxColors.surface,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: LuxColors.gold.withValues(alpha: 0.15)),
          ),
          child: Column(children: [
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 16, vertical: 14),
              child: Row(children: [
                Expanded(flex: 3, child: Text('المستوى', style: head)),
                Expanded(flex: 4, child: Text('نقاط الوصول', style: head)),
                Expanded(flex: 4, child: Text('نقاط التجديد', style: head)),
                Expanded(flex: 2, child: Text('الأيام', style: head)),
              ]),
            ),
            for (final v in vipLevels) ...[
              const Divider(height: 1),
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                child: Row(children: [
                  Expanded(flex: 3, child: Align(alignment: AlignmentDirectional.centerStart, child: VipBadge(level: v.level, height: 20))),
                  Expanded(flex: 4, child: Text(_fmt.format(v.totalPoints))),
                  Expanded(flex: 4, child: Text(_fmt.format(v.keepPoints))),
                  Expanded(flex: 2, child: Text('${v.days}')),
                ]),
              ),
            ],
          ]),
        ),
      ]),
    );
  }
}
