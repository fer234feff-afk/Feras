// lib/features/settings/settings_page.dart
// الإعدادات: المحظورين، تسجيل الخروج، حذف الحساب (مطلوب من Apple)
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/theme/lux_theme.dart';

class SettingsPage extends StatelessWidget {
  const SettingsPage({super.key});

  Future<void> _signOut(BuildContext context) async {
    await Supabase.instance.client.auth.signOut();
    if (context.mounted) Navigator.of(context).popUntil((r) => r.isFirst);
  }

  Future<void> _deleteAccount(BuildContext context) async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (c) => AlertDialog(
        title: const Text('حذف الحساب نهائياً'),
        content: const Text('بيتم حذف حسابك وغرفتك وبياناتك ولا يمكن التراجع. متأكد؟'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(c, false), child: const Text('إلغاء')),
          TextButton(
            onPressed: () => Navigator.pop(c, true),
            child: const Text('احذف', style: TextStyle(color: LuxColors.danger)),
          ),
        ],
      ),
    );
    if (ok != true) return;
    try {
      await Supabase.instance.client.rpc('delete_my_account');
      await Supabase.instance.client.auth.signOut();
      if (context.mounted) Navigator.of(context).popUntil((r) => r.isFirst);
    } catch (_) {
      if (context.mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('تعذّر حذف الحساب، حاول مرة ثانية')));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('الإعدادات')),
      body: ListView(padding: const EdgeInsets.all(16), children: [
        ListTile(
          leading: const Icon(Icons.block_rounded),
          title: const Text('الحسابات المحظورة'),
          trailing: const Icon(Icons.chevron_left_rounded, color: LuxColors.textMuted),
          onTap: () => Navigator.of(context).push(MaterialPageRoute(builder: (_) => const BlockedUsersPage())),
        ),
        // TODO: ضع روابط صفحات الخصوصية والشروط (Apple تطلب رابط سياسة الخصوصية)
        const ListTile(leading: Icon(Icons.privacy_tip_rounded), title: Text('سياسة الخصوصية')),
        const ListTile(leading: Icon(Icons.description_rounded), title: Text('شروط الاستخدام')),
        const Divider(height: 32),
        ListTile(
          leading: const Icon(Icons.logout_rounded),
          title: const Text('تسجيل الخروج'),
          onTap: () => _signOut(context),
        ),
        ListTile(
          leading: const Icon(Icons.delete_forever_rounded, color: LuxColors.danger),
          title: const Text('حذف الحساب', style: TextStyle(color: LuxColors.danger)),
          onTap: () => _deleteAccount(context),
        ),
      ]),
    );
  }
}

final blockedUsersProvider = FutureProvider.autoDispose<List<Map<String, dynamic>>>((ref) async {
  final db = Supabase.instance.client;
  final uid = db.auth.currentUser?.id;
  if (uid == null) return [];
  return db
      .from('user_blocks')
      .select('blocked_id, profiles!user_blocks_blocked_id_fkey(id, display_name, avatar_url)')
      .eq('blocker_id', uid)
      .order('created_at', ascending: false);
});

class BlockedUsersPage extends ConsumerWidget {
  const BlockedUsersPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(blockedUsersProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('الحسابات المحظورة')),
      body: async.when(
        loading: () => const Center(child: CircularProgressIndicator(color: LuxColors.gold)),
        error: (_, __) => const Center(child: Text('تعذّر التحميل')),
        data: (rows) {
          if (rows.isEmpty) {
            return const Center(child: Text('ما حظرت أحد', style: TextStyle(color: LuxColors.textMuted)));
          }
          return ListView.builder(
            itemCount: rows.length,
            itemBuilder: (_, i) {
              final p = (rows[i]['profiles'] as Map?)?.cast<String, dynamic>() ?? {};
              final name = (p['display_name'] as String?) ?? 'مستخدم';
              return ListTile(
                leading: GoldAvatar(url: p['avatar_url'] as String?, name: name, size: 44),
                title: Text(name),
                trailing: TextButton(
                  child: const Text('إلغاء الحظر'),
                  onPressed: () async {
                    await Supabase.instance.client
                        .rpc('unblock_user', params: {'p_user_id': rows[i]['blocked_id']});
                    ref.invalidate(blockedUsersProvider);
                  },
                ),
              );
            },
          );
        },
      ),
    );
  }
}
