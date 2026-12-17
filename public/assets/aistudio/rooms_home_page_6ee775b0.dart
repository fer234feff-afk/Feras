// lib/features/rooms/rooms_home_page.dart
// قائمة الغرف: مميزة / رائجة / جديدة + زر "غرفتي" + تحديث مباشر
import 'dart:async';

import 'package:cached_network_image/cached_network_image.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/theme/lux_theme.dart';

enum RoomsTab { featured, popular, latest }

class RoomSummary {
  RoomSummary({
    required this.id,
    required this.title,
    required this.memberCount,
    this.category,
    this.coverUrl,
    this.isPrivate = false,
    this.isFeatured = false,
    this.ownerId,
  });

  final String id;
  final String title;
  final String? category;
  final String? coverUrl;
  final bool isPrivate;
  final bool isFeatured;
  final int memberCount;
  final String? ownerId;

  factory RoomSummary.fromMap(Map<String, dynamic> m) {
    var count = 0;
    final members = m['room_members'];
    if (members is List && members.isNotEmpty && members.first is Map) {
      count = ((members.first as Map)['count'] as num?)?.toInt() ?? 0;
    }
    return RoomSummary(
      id: m['id'] as String,
      title: (m['name'] ?? m['title'] ?? 'غرفة') as String,
      category: m['category'] as String?,
      coverUrl: m['cover_url'] as String?,
      isPrivate: (m['is_private'] as bool?) ?? false,
      isFeatured: (m['is_featured'] as bool?) ?? false,
      memberCount: count,
      ownerId: m['owner_id'] as String?,
    );
  }
}

final roomsProvider =
    FutureProvider.autoDispose.family<List<RoomSummary>, RoomsTab>((ref, tab) async {
  final db = Supabase.instance.client;
  var query = db.from('voice_rooms').select('*, room_members(count)').eq('is_active', true);
  if (tab == RoomsTab.featured) query = query.eq('is_featured', true);
  final rows = await query.order('created_at', ascending: false).limit(60);
  final rooms = rows.map(RoomSummary.fromMap).toList();
  if (tab == RoomsTab.popular) {
    rooms.sort((a, b) => b.memberCount.compareTo(a.memberCount));
  }
  return rooms;
});

final myRoomProvider = FutureProvider.autoDispose<RoomSummary?>((ref) async {
  final db = Supabase.instance.client;
  final uid = db.auth.currentUser?.id;
  if (uid == null) return null;
  final row = await db
      .from('voice_rooms')
      .select('*, room_members(count)')
      .eq('owner_id', uid)
      .maybeSingle();
  return row == null ? null : RoomSummary.fromMap(row);
});

/// المكان الوحيد اللي يفتح الغرفة — اربطه بصفحة الغرفة عندك
void openRoom(BuildContext context, RoomSummary room) {
  // TODO: Navigator.push(context, MaterialPageRoute(builder: (_) => RoomPage(roomId: room.id)));
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text('فتح: ${room.title}')));
}

class RoomsHomePage extends ConsumerStatefulWidget {
  const RoomsHomePage({super.key});
  @override
  ConsumerState<RoomsHomePage> createState() => _RoomsHomePageState();
}

class _RoomsHomePageState extends ConsumerState<RoomsHomePage> {
  RealtimeChannel? _channel;
  Timer? _debounce;

  @override
  void initState() {
    super.initState();
    _channel = Supabase.instance.client
        .channel('rooms-list')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'room_members',
          callback: (_) => _refreshSoon(),
        )
        .subscribe();
  }

  void _refreshSoon() {
    _debounce?.cancel();
    _debounce = Timer(const Duration(seconds: 2), () {
      if (!mounted) return;
      for (final t in RoomsTab.values) {
        ref.invalidate(roomsProvider(t));
      }
    });
  }

  @override
  void dispose() {
    _debounce?.cancel();
    if (_channel != null) Supabase.instance.client.removeChannel(_channel!);
    super.dispose();
  }

  Future<void> _openMyRoom() async {
    final room = await ref.read(myRoomProvider.future);
    if (!mounted) return;
    if (room == null) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('ما لقينا غرفتك الشخصية')));
      return;
    }
    openRoom(context, room);
  }

  @override
  Widget build(BuildContext context) {
    return DefaultTabController(
      length: 3,
      child: Scaffold(
        appBar: AppBar(
          title: ShaderMask(
            shaderCallback: (r) => LuxColors.goldGradient.createShader(r),
            child: const Text('FFF KSA',
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w900, color: Colors.white, letterSpacing: 2)),
          ),
          actions: [
            Padding(
              padding: const EdgeInsetsDirectional.only(end: 12),
              child: GoldButton(label: 'غرفتي', icon: Icons.home_rounded, onPressed: _openMyRoom),
            ),
          ],
          bottom: const TabBar(tabs: [Tab(text: 'مميزة'), Tab(text: 'رائجة'), Tab(text: 'جديدة')]),
        ),
        body: const TabBarView(children: [
          _RoomsGrid(tab: RoomsTab.featured),
          _RoomsGrid(tab: RoomsTab.popular),
          _RoomsGrid(tab: RoomsTab.latest),
        ]),
      ),
    );
  }
}

class _RoomsGrid extends ConsumerWidget {
  const _RoomsGrid({required this.tab});
  final RoomsTab tab;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final async = ref.watch(roomsProvider(tab));
    return RefreshIndicator(
      color: LuxColors.gold,
      onRefresh: () => ref.refresh(roomsProvider(tab).future),
      child: async.when(
        loading: () => const Center(child: CircularProgressIndicator(color: LuxColors.gold)),
        error: (e, _) => _Message(
          icon: Icons.wifi_off_rounded,
          text: 'تعذّر تحميل الغرف',
          action: GoldButton(label: 'إعادة المحاولة', onPressed: () => ref.invalidate(roomsProvider(tab))),
        ),
        data: (rooms) {
          if (rooms.isEmpty) {
            return const _Message(icon: Icons.mic_off_rounded, text: 'لا توجد غرف هنا حالياً');
          }
          return GridView.builder(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.all(14),
            gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
              crossAxisCount: 2,
              mainAxisSpacing: 14,
              crossAxisSpacing: 14,
              childAspectRatio: 0.82,
            ),
            itemCount: rooms.length,
            itemBuilder: (_, i) => RoomCard(room: rooms[i]),
          );
        },
      ),
    );
  }
}

class RoomCard extends StatelessWidget {
  const RoomCard({super.key, required this.room});
  final RoomSummary room;

  @override
  Widget build(BuildContext context) {
    return GestureDetector(
      onTap: () => openRoom(context, room),
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(20),
          gradient: LuxColors.cardGradient,
          border: Border.all(
            color: room.isFeatured ? LuxColors.gold.withValues(alpha: 0.7) : Colors.white.withValues(alpha: 0.06),
          ),
          boxShadow: room.isFeatured
              ? [BoxShadow(color: LuxColors.gold.withValues(alpha: 0.18), blurRadius: 18)]
              : null,
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          Expanded(
            child: Stack(fit: StackFit.expand, children: [
              if (room.coverUrl != null && room.coverUrl!.isNotEmpty)
                CachedNetworkImage(imageUrl: room.coverUrl!, fit: BoxFit.cover)
              else
                Container(
                  decoration: BoxDecoration(gradient: LinearGradient(
                    colors: [LuxColors.goldDark.withValues(alpha: 0.5), LuxColors.surface],
                    begin: Alignment.topRight,
                    end: Alignment.bottomLeft,
                  )),
                  child: const Icon(Icons.graphic_eq_rounded, size: 46, color: LuxColors.gold),
                ),
              const DecoratedBox(
                decoration: BoxDecoration(gradient: LinearGradient(
                  colors: [Colors.transparent, Color(0xCC000000)],
                  begin: Alignment.center,
                  end: Alignment.bottomCenter,
                )),
              ),
              PositionedDirectional(
                top: 8,
                start: 8,
                child: _Pill(icon: Icons.headset_rounded, text: '${room.memberCount}'),
              ),
              if (room.isPrivate)
                const PositionedDirectional(top: 8, end: 8, child: _Pill(icon: Icons.lock_rounded, text: '')),
            ]),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(12, 10, 12, 12),
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(room.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(color: LuxColors.text, fontWeight: FontWeight.w700, fontSize: 15)),
              if (room.category != null) ...[
                const SizedBox(height: 4),
                Text(room.category!, style: const TextStyle(color: LuxColors.textMuted, fontSize: 12)),
              ],
            ]),
          ),
        ]),
      ),
    );
  }
}

class _Pill extends StatelessWidget {
  const _Pill({required this.icon, required this.text});
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) {
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: Colors.black.withValues(alpha: 0.55),
        borderRadius: BorderRadius.circular(20),
        border: Border.all(color: LuxColors.gold.withValues(alpha: 0.4)),
      ),
      child: Row(mainAxisSize: MainAxisSize.min, children: [
        Icon(icon, size: 13, color: LuxColors.gold),
        if (text.isNotEmpty) ...[
          const SizedBox(width: 4),
          Text(text, style: const TextStyle(color: LuxColors.text, fontSize: 12, fontWeight: FontWeight.w600)),
        ],
      ]),
    );
  }
}

class _Message extends StatelessWidget {
  const _Message({required this.icon, required this.text, this.action});
  final IconData icon;
  final String text;
  final Widget? action;
  @override
  Widget build(BuildContext context) {
    return ListView(physics: const AlwaysScrollableScrollPhysics(), children: [
      const SizedBox(height: 120),
      Icon(icon, size: 56, color: LuxColors.gold.withValues(alpha: 0.6)),
      const SizedBox(height: 14),
      Text(text, textAlign: TextAlign.center, style: const TextStyle(color: LuxColors.textMuted, fontSize: 15)),
      if (action != null) ...[const SizedBox(height: 18), Center(child: action!)],
    ]);
  }
}
