UPDATE contributions
   SET status = 'withdrawn'
 WHERE status = 'rejected' AND reviewer_id IS NULL AND review_note = 'Vom Autor (Admin) zurückgezogen';
