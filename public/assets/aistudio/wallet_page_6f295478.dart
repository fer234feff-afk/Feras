// lib/features/wallet/wallet_page.dart
// محفظتي + صفحة الاشتراك
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:intl/intl.dart';

import '../../core/theme/lux_theme.dart';
import '../profile/profile_data.dart';

final _fmt = NumberFormat.decimalPattern('en');

class CoinPack {
  const CoinPack(this.productId, this.coins, this.price);
  final String productId; // نفس المعرّف اللي بتسويه في App Store Connect
  final int coins;
  final String price;
}

const coinPacks = <CoinPack>[
  CoinPack('fff.coins.099', 33750, '0.99 \$'),
  CoinPack('fff.coins.499', 176850, '4.99 \$'),
  CoinPack('fff.coins.999', 369450, '9.99 \$'),
  CoinPack('fff.coins.1999', 755550, '19.99 \$'),
  CoinPack('fff.coins.4999', 1928700, '49.99 \$'),
  CoinPack('fff.coins.9999', 4018050, '99.99 \$'),
];

/// TODO مرحلة المحفظة: ربط الشراء بـ Apple (in_app_purchase) + التحقق من الإيصال في السيرفر
Future<void> buyCoins(BuildContext context, CoinPack pack) async {
  ScaffoldMessenger.of(context).showSnackBar(
    const SnackBar(content: Text('الشراء يتفعّل بعد ربط مشتريات Apple')),
  );
}

class WalletPage extends ConsumerWidget {
  const WalletPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final balance = ref.watch(walletBalanceProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('محفظتي'),
        actions: [
          // TODO: سجل العمليات
          IconButton(onPressed: () {}, icon: const Icon(Icons.receipt_long_rounded, color: LuxColors.gold)),
        ],
      ),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        _Card(
          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const SubscriptionPage())),
          child: const Row(children: [
            Icon(Icons.auto_awesome_rounded, color: LuxColors.gold, size: 30),
            SizedBox(width: 14),
            Expanded(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('الاشتراك الذهبي', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                SizedBox(height: 2),
                Text('رصيد يومي والمزيد', style: TextStyle(color: LuxColors.textMuted)),
              ]),
            ),
            Icon(Icons.chevron_left_rounded, color: LuxColors.textMuted),
          ]),
        ),
        const SizedBox(height: 16),
        Container(
          padding: const EdgeInsets.symmetric(vertical: 28),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(26),
            gradient: const LinearGradient(colors: [Color(0xFF2A2412), Color(0xFF15141C)],
                begin: Alignment.topRight, end: Alignment.bottomLeft),
            border: Border.all(color: LuxColors.gold.withValues(alpha: 0.5)),
            boxShadow: [BoxShadow(color: LuxColors.gold.withValues(alpha: 0.15), blurRadius: 24)],
          ),
          child: Column(children: [
            const Text('الرصيد', style: TextStyle(color: LuxColors.textMuted, fontSize: 16)),
            const SizedBox(height: 8),
            Row(mainAxisAlignment: MainAxisAlignment.center, children: [
              Text(_fmt.format(balance.valueOrNull ?? 0),
                  style: const TextStyle(fontSize: 40, fontWeight: FontWeight.w900, color: LuxColors.text)),
              const SizedBox(width: 10),
              const Icon(Icons.monetization_on_rounded, color: LuxColors.gold, size: 34),
            ]),
          ]),
        ),
        const SizedBox(height: 20),
        GridView.builder(
          shrinkWrap: true,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: coinPacks.length,
          gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 3, mainAxisSpacing: 12, crossAxisSpacing: 12, childAspectRatio: 0.95),
          itemBuilder: (_, i) {
            final p = coinPacks[i];
            return _Card(
              padding: const EdgeInsets.all(10),
              onTap: () => buyCoins(context, p),
              child: Column(mainAxisAlignment: MainAxisAlignment.spaceEvenly, children: [
                const Icon(Icons.monetization_on_rounded, color: LuxColors.gold, size: 28),
                FittedBox(
                  child: Text(_fmt.format(p.coins),
                      style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w900)),
                ),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(vertical: 6),
                  decoration: BoxDecoration(gradient: LuxColors.goldGradient, borderRadius: BorderRadius.circular(20)),
                  child: Text(p.price,
                      textAlign: TextAlign.center,
                      textDirection: TextDirection.ltr,
                      style: const TextStyle(color: Colors.black, fontWeight: FontWeight.w800)),
                ),
              ]),
            );
          },
        ),
        const SizedBox(height: 24),
        const Text('بالشراء أنت توافق على شروط الخدمة وسياسة الخصوصية.',
            textAlign: TextAlign.center, style: TextStyle(color: LuxColors.textMuted)),
        const SizedBox(height: 12),
        // TODO: روابط الشروط والخصوصية
        const Row(mainAxisAlignment: MainAxisAlignment.center, children: [
          Text('شروط الخدمة', style: TextStyle(color: LuxColors.gold, fontWeight: FontWeight.w700)),
          SizedBox(width: 24),
          Text('سياسة الخصوصية', style: TextStyle(color: LuxColors.gold, fontWeight: FontWeight.w700)),
        ]),
      ]),
    );
  }
}

class _Card extends StatelessWidget {
  const _Card({required this.child, this.onTap, this.padding = const EdgeInsets.all(18)});
  final Widget child;
  final VoidCallback? onTap;
  final EdgeInsets padding;
  @override
  Widget build(BuildContext context) {
    return Material(
      color: LuxColors.surface,
      borderRadius: BorderRadius.circular(22),
      child: InkWell(
        borderRadius: BorderRadius.circular(22),
        onTap: onTap,
        child: Container(
          padding: padding,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(22),
            border: Border.all(color: LuxColors.gold.withValues(alpha: 0.14)),
          ),
          child: child,
        ),
      ),
    );
  }
}

// ---------------- الاشتراك ----------------

class _Plan {
  const _Plan(this.name, this.monthly, this.instant, this.daily, this.price);
  final String name;
  final int monthly;
  final int instant;
  final int daily;
  final String price;
}

const _plans = [
  _Plan('ذهبي', 630000, 180000, 15000, '9.99 \$'),
  _Plan('بلاتيني', 1400000, 400000, 33000, '19.99 \$'),
  _Plan('ماسي', 3600000, 1000000, 87000, '49.99 \$'),
];

class SubscriptionPage extends StatefulWidget {
  const SubscriptionPage({super.key});
  @override
  State<SubscriptionPage> createState() => _SubscriptionPageState();
}

class _SubscriptionPageState extends State<SubscriptionPage> {
  int _sel = 0;

  @override
  Widget build(BuildContext context) {
    final p = _plans[_sel];
    return Scaffold(
      appBar: AppBar(title: const Text('الاشتراك')),
      body: ListView(padding: const EdgeInsets.fromLTRB(16, 8, 16, 160), children: [
        Row(children: [
          for (var i = 0; i < _plans.length; i++)
            Expanded(
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 4),
                child: GestureDetector(
                  onTap: () => setState(() => _sel = i),
                  child: AnimatedContainer(
                    duration: const Duration(milliseconds: 200),
                    padding: const EdgeInsets.symmetric(vertical: 12),
                    decoration: BoxDecoration(
                      gradient: i == _sel ? LuxColors.goldGradient : null,
                      color: i == _sel ? null : LuxColors.surface,
                      borderRadius: BorderRadius.circular(30),
                      border: Border.all(color: LuxColors.gold.withValues(alpha: 0.4)),
                    ),
                    child: Text(_plans[i].name,
                        textAlign: TextAlign.center,
                        style: TextStyle(
                            color: i == _sel ? Colors.black : LuxColors.text, fontWeight: FontWeight.w800)),
                  ),
                ),
              ),
            ),
        ]),
        const SizedBox(height: 28),
        const Icon(Icons.diamond_rounded, color: LuxColors.gold, size: 90),
        const SizedBox(height: 8),
        Text('اشتراك ${p.name}',
            textAlign: TextAlign.center, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w900)),
        const Text('غير مفعّل', textAlign: TextAlign.center, style: TextStyle(color: LuxColors.textMuted)),
        const SizedBox(height: 24),
        Container(
          padding: const EdgeInsets.all(18),
          decoration: BoxDecoration(
            color: LuxColors.surface,
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: LuxColors.gold.withValues(alpha: 0.2)),
          ),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('الرصيد الشهري', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
            const SizedBox(height: 12),
            Row(children: [
              Text(_fmt.format(p.monthly),
                  style: const TextStyle(color: LuxColors.gold, fontSize: 34, fontWeight: FontWeight.w900)),
              const SizedBox(width: 6),
              const Text('رصيد', style: TextStyle(fontSize: 16)),
            ]),
            const SizedBox(height: 14),
            Row(children: [
              Expanded(child: _Stat(icon: Icons.bolt_rounded, value: p.instant, label: 'فوراً')),
              const SizedBox(width: 12),
              Expanded(child: _Stat(icon: Icons.calendar_month_rounded, value: p.daily, label: 'يومياً، تلقائياً')),
            ]),
          ]),
        ),
      ]),
      bottomSheet: Container(
        color: LuxColors.bg,
        padding: EdgeInsets.fromLTRB(16, 10, 16, MediaQuery.paddingOf(context).bottom + 10),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          SizedBox(
            width: double.infinity,
            child: GoldButton(
              label: 'اشترك — ${p.price} شهرياً',
              // TODO مرحلة المحفظة: اشتراك Apple
              onPressed: () => ScaffoldMessenger.of(context).showSnackBar(
                  const SnackBar(content: Text('الاشتراك يتفعّل بعد ربط مشتريات Apple'))),
            ),
          ),
          const SizedBox(height: 8),
          const Text('يتجدد شهرياً حتى تلغيه. تقدر تلغيه من إعدادات حساب Apple.',
              textAlign: TextAlign.center, style: TextStyle(color: LuxColors.textMuted, fontSize: 12)),
          const SizedBox(height: 6),
          // TODO: استعادة المشتريات (Apple تطلبها)
          const Text('استعادة المشتريات',
              style: TextStyle(color: LuxColors.gold, decoration: TextDecoration.underline, fontSize: 13)),
        ]),
      ),
    );
  }
}

class _Stat extends StatelessWidget {
  const _Stat({required this.icon, required this.value, required this.label});
  final IconData icon;
  final int value;
  final String label;
  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(color: LuxColors.surfaceHigh, borderRadius: BorderRadius.circular(18)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Icon(icon, color: LuxColors.gold),
        const SizedBox(height: 8),
        Text(_fmt.format(value), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900)),
        Text(label, style: const TextStyle(color: LuxColors.textMuted)),
      ]),
    );
  }
}
