// lib/features/profile/me_page.dart
// صفحة حسابي (نفس ترتيب الصورة، بشكل ذهبي فخم)
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/theme/lux_theme.dart';
import '../../core/vip/vip.dart';
import '../settings/settings_page.dart';
import 'profile_data.dart';
import 'visitors_page.dart';
import '../wallet/wallet_page.dart';
import '../wallet/vip_page.dart';

final _fmt = NumberFormat.decimalPattern('en');

class MePage extends ConsumerWidget {
  const MePage({super.key});

  void _push(BuildContext context, Widget page) =>
      Navigator.of(context).push(MaterialPageRoute(builder: (_) => page));

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final profile = ref.watch(myProfileProvider);
    return Scaffold(
      body: Stack(children: [
        const _Backdrop(),
        RefreshIndicator(
          color: LuxColors.gold,
          onRefresh: () async {
            ref.invalidate(walletBalanceProvider);
            await ref.refresh(myProfileProvider.future);
          },
          child: ListView(
            padding: EdgeInsets.fromLTRB(16, MediaQuery.paddingOf(context).top + 12, 16, 120),
            children: [
              profile.when(
                loading: () => const SizedBox(
                    height: 140, child: Center(child: CircularProgressIndicator(color: LuxColors.gold))),
                error: (_, __) => const SizedBox(height: 140, child: Center(child: Text('تعذّر تحميل ملفك'))),
                data: (p) => _Header(profile: p),
              ),
              const SizedBox(height: 18),
              _Group(children: [
                _Row(icon: Icons.account_balance_wallet_outlined, title: 'محفظتي',
                    onTap: () => _push(context, const WalletPage())),
                _Row(icon: Icons.stars_outlined, title: 'الاشتراك',
                    onTap: () => _push(context, const SubscriptionPage())),
                _Row(icon: Icons.workspace_premium_outlined, title: 'VIP',
                    onTap: () => _push(context, const VipPage())),
                // TODO المرحلة 4: المتجر والزينة
                _Row(icon: Icons.shopping_bag_outlined, title: 'المتجر', onTap: () {}),
                _Row(icon: Icons.auto_awesome_outlined, title: 'الزينة', onTap: () {}),
              ]),
              const SizedBox(height: 14),
              _Group(children: [
                _Row(icon: Icons.visibility_outlined, title: 'من زار حسابي',
                    onTap: () => _push(context, const VisitorsPage())),
                // TODO المرحلة 3: لحظاتي، الأصدقاء، العلاقات
                _Row(icon: Icons.bolt_outlined, title: 'لحظاتي', onTap: () {}),
                _Row(icon: Icons.people_outline_rounded, title: 'الأصدقاء', onTap: () {}),
                _Row(icon: Icons.favorite_border_rounded, title: 'العلاقات', onTap: () {}),
              ]),
              const SizedBox(height: 14),
              _Group(children: [
                _Row(icon: Icons.settings_outlined, title: 'الإعدادات',
                    onTap: () => _push(context, const SettingsPage())),
              ]),
            ],
          ),
        ),
      ]),
    );
  }
}

class _Backdrop extends StatelessWidget {
  const _Backdrop();
  @override
  Widget build(BuildContext context) {
    return Container(
      height: 320,
      decoration: BoxDecoration(
        gradient: RadialGradient(
          center: const Alignment(0.8, -1),
          radius: 1.3,
          colors: [LuxColors.gold.withValues(alpha: 0.22), LuxColors.bg],
        ),
      ),
    );
  }
}

class _Header extends ConsumerWidget {
  const _Header({required this.profile});
  final Map<String, dynamic>? profile;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final name = (profile?['display_name'] as String?) ?? 'مستخدم FFF';
    final avatar = profile?['avatar_url'] as String?;
    final publicId = (profile?['public_id'] as num?)?.toInt();
    final vip = vipLevelFor((profile?['vip_points'] as num?)?.toInt() ?? 0);
    final balance = ref.watch(walletBalanceProvider).valueOrNull ?? 0;

    return Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      GoldAvatar(url: avatar, name: name, size: 96),
      const SizedBox(width: 14),
      Expanded(
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          const SizedBox(height: 6),
          Text(name,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: TextStyle(color: nameColorFor(vip), fontSize: 24, fontWeight: FontWeight.w800)),
          const SizedBox(height: 6),
          if (publicId != null)
            GestureDetector(
              onTap: () {
                Clipboard.setData(ClipboardData(text: '$publicId'));
                ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تم نسخ الـ ID')));
              },
              child: Row(children: [
                Container(
                  padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 1),
                  decoration: BoxDecoration(gradient: LuxColors.goldGradient, borderRadius: BorderRadius.circular(6)),
                  child: const Text('ID', style: TextStyle(color: Colors.black, fontWeight: FontWeight.w900, fontSize: 12)),
                ),
                const SizedBox(width: 6),
                Text('$publicId',
                    style: const TextStyle(color: LuxColors.goldLight, fontSize: 20, fontWeight: FontWeight.w800)),
                const SizedBox(width: 6),
                const Icon(Icons.copy_rounded, size: 15, color: LuxColors.textMuted),
              ]),
            ),
          const SizedBox(height: 8),
          Row(children: [
            VipBadge(level: vip),
            if (vip > 0) const SizedBox(width: 10),
            const Icon(Icons.monetization_on_rounded, color: LuxColors.gold, size: 16),
            const SizedBox(width: 4),
            Text(_fmt.format(balance),
                style: const TextStyle(color: LuxColors.text, fontWeight: FontWeight.w700)),
          ]),
        ]),
      ),
      OutlinedButton.icon(
        // TODO: صفحة تعديل الملف
        onPressed: () {},
        icon: const Icon(Icons.edit_rounded, size: 16),
        label: const Text('تعديل'),
        style: OutlinedButton.styleFrom(
          foregroundColor: LuxColors.gold,
          side: const BorderSide(color: LuxColors.gold),
          shape: const StadiumBorder(),
        ),
      ),
    ]);
  }
}

class _Group extends StatelessWidget {
  const _Group({required this.children});
  final List<Widget> children;
  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        color: LuxColors.surface.withValues(alpha: 0.92),
        borderRadius: BorderRadius.circular(22),
        border: Border.all(color: LuxColors.gold.withValues(alpha: 0.14)),
      ),
      child: Column(children: [
        for (var i = 0; i < children.length; i++) ...[
          children[i],
          if (i < children.length - 1) const Divider(height: 1, indent: 60, endIndent: 16),
        ],
      ]),
    );
  }
}

class _Row extends StatelessWidget {
  const _Row({required this.icon, required this.title, required this.onTap, this.trailingText});
  final IconData icon;
  final String title;
  final VoidCallback onTap;
  final String? trailingText;
  @override
  Widget build(BuildContext context) {
    return ListTile(
      contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 4),
      onTap: onTap,
      leading: Icon(icon, color: LuxColors.gold, size: 26),
      title: Text(title, style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w600)),
      trailing: Row(mainAxisSize: MainAxisSize.min, children: [
        if (trailingText != null)
          Text(trailingText!, style: const TextStyle(color: LuxColors.textMuted, fontSize: 16)),
        const Icon(Icons.chevron_left_rounded, color: LuxColors.textMuted),
      ]),
    );
  }
}
