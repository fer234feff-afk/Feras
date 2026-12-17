// lib/features/profile/profile_data.dart
// كل استعلامات صفحة حسابي في مكان واحد
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/vip/vip.dart';

SupabaseClient get _db => Supabase.instance.client;

class UserLite {
  UserLite({required this.id, required this.name, this.avatarUrl, this.publicId, this.vipPoints = 0});
  final String id;
  final String name;
  final String? avatarUrl;
  final int? publicId;
  final int vipPoints;
  int get vipLevel => vipLevelFor(vipPoints);

  factory UserLite.fromMap(Map<String, dynamic> m) => UserLite(
        id: m['id'] as String,
        name: (m['display_name'] as String?) ?? 'مستخدم',
        avatarUrl: m['avatar_url'] as String?,
        publicId: (m['public_id'] as num?)?.toInt(),
        vipPoints: (m['vip_points'] as num?)?.toInt() ?? 0,
      );
}

final myProfileProvider = FutureProvider.autoDispose<Map<String, dynamic>?>((ref) async {
  final uid = _db.auth.currentUser?.id;
  if (uid == null) return null;
  return _db.from('profiles').select().eq('id', uid).maybeSingle();
});

/// رصيد العملات — TODO: تأكد من اسم جدول المحفظة عندك لما ترسل ملف migration المحفظة
final walletBalanceProvider = FutureProvider.autoDispose<int>((ref) async {
  final uid = _db.auth.currentUser?.id;
  if (uid == null) return 0;
  try {
    final row = await _db.from('wallets').select('balance').eq('user_id', uid).maybeSingle();
    return (row?['balance'] as num?)?.toInt() ?? 0;
  } catch (_) {
    return 0;
  }
});

class Visitor {
  Visitor({required this.user, required this.count, required this.lastAt});
  final UserLite user;
  final int count;
  final DateTime lastAt;
}

final visitorsProvider = FutureProvider.autoDispose<List<Visitor>>((ref) async {
  final rows = await _db.rpc('my_profile_visitors') as List;
  return rows.map((r) {
    final m = (r as Map).cast<String, dynamic>();
    return Visitor(
      user: UserLite(
        id: m['visitor_id'] as String,
        name: (m['display_name'] as String?) ?? 'مستخدم',
        avatarUrl: m['avatar_url'] as String?,
        publicId: (m['public_id'] as num?)?.toInt(),
        vipPoints: (m['vip_points'] as num?)?.toInt() ?? 0,
      ),
      count: (m['visit_count'] as num).toInt(),
      lastAt: DateTime.parse(m['last_visited_at'] as String).toLocal(),
    );
  }).toList();
});

/// سجّل زيارة لما تفتح ملف شخص ثاني
Future<void> recordProfileVisit(String profileId) async {
  try {
    await _db.rpc('record_profile_visit', params: {'p_profile_id': profileId});
  } catch (_) {}
}

String timeAgo(DateTime t) {
  final d = DateTime.now().difference(t);
  if (d.inMinutes < 1) return 'الآن';
  if (d.inMinutes < 60) return 'قبل ${d.inMinutes} دقيقة';
  if (d.inHours == 1) return 'قبل ساعة واحدة';
  if (d.inHours == 2) return 'قبل ساعتين';
  if (d.inHours < 24) return 'قبل ${d.inHours} ساعات';
  if (d.inDays == 1) return 'أمس';
  return 'قبل ${d.inDays} يوم';
}
