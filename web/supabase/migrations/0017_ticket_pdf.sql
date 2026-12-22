-- Chamados: anexos também em PDF (relatórios), até 10 MB cada. Continuam no bucket privado e
-- são apagados quando o chamado é fechado.
update storage.buckets
   set file_size_limit = 10485760,
       allowed_mime_types = array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/pdf']
 where id = 'ticket-files';
